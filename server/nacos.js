const { NacosNamingClient } = require('nacos');
const os = require('os');

class NacosRegistry {
  constructor(options = {}) {
    this.serverAddr = options.serverAddr || process.env.NACOS_SERVER || 'nacos:8848';
    this.namespace = options.namespace || process.env.NACOS_NAMESPACE || 'public';
    this.serviceName = options.serviceName || process.env.NACOS_SERVICE_NAME
      || process.env.PROJECT_NAME || 'fde-service';
    this.groupName = options.groupName || process.env.NACOS_GROUP || 'DEFAULT_GROUP';
    this.port = parseInt(options.port || process.env.SERVER_PORT || '80', 10);
    this.ip = options.ip || process.env.POD_IP || this._getLocalIP();
    this.enabled = process.env.NACOS_ENABLED !== 'false';
    this.username = options.username || process.env.NACOS_USERNAME || 'nacos';
    this.password = options.password || process.env.NACOS_PASSWORD || 'nacos';

    this.appKey = options.appKey || process.env.APP_KEY || this.serviceName;

    this.client = null;
    this.registered = false;
  }

  _buildAuthUrls() {
    const appKey = this.appKey;
    const authUrls = {
      excludeUrls: `/${appKey}/**,/api/${appKey}/**`,
      notAuthenticationUrls: '',
    };
    return JSON.stringify(authUrls);
  }

  _buildGatewayRoutes() {
    const appKey = this.appKey;
    const routes = [
      {
        id: `${appKey}_api_route`,
        uri: `lb://${appKey}`,
        predicates: [{ name: 'Path', args: { pattern: `/api/${appKey}/**` } }],
        filters: [{
          name: 'RewritePath',
          args: { regexp: '/api/(?<segment>.*)', replacement: '/${segment}' },
        }],
      },
      {
        id: `${appKey}_static_route`,
        uri: `lb://${appKey}`,
        predicates: [{ name: 'Path', args: { pattern: `/${appKey}/**` } }],
      },
    ];
    return JSON.stringify(routes);
  }

  _getLocalIP() {
    for (const ifaces of Object.values(os.networkInterfaces())) {
      for (const iface of ifaces) {
        if (iface.family === 'IPv4' && !iface.internal) return iface.address;
      }
    }
    return '127.0.0.1';
  }

  async init() {
    if (!this.enabled) {
      console.log('[Nacos] 服务注册已禁用');
      return false;
    }

    try {
      this.client = new NacosNamingClient({
        logger: console,
        serverList: this.serverAddr,
        namespace: this.namespace,
        username: this.username,
        password: this.password,
      });

      await this.client.ready();
      console.log(`[Nacos] 已连接: ${this.serverAddr} (namespace=${this.namespace})`);
      return true;
    } catch (e) {
      console.error('[Nacos] 连接失败:', e.message);
      return false;
    }
  }

  async register(metadata = {}) {
    if (!this.enabled || !this.client) return false;

    const instance = {
      ip: this.ip,
      port: this.port,
      weight: 1.0,
      ephemeral: true,
      clusterName: 'DEFAULT',
      metadata: {
        version: '1.0.0',
        routes: this._buildGatewayRoutes(),
        authUrls: this._buildAuthUrls(),
        ...metadata,
      },
    };

    console.log(`[Nacos] 正在注册: ${this.serviceName}@${this.ip}:${this.port}`);

    try {
      await this.client.registerInstance(this.serviceName, instance, this.groupName);
      this.registered = true;
      console.log(`[Nacos] 注册成功: ${this.serviceName}@${this.ip}:${this.port}`);
      return true;
    } catch (e) {
      console.error('[Nacos] 注册失败:', e.message);
      return false;
    }
  }

  async deregister() {
    if (!this.enabled || !this.client || !this.registered) return false;
    try {
      await this.client.deregisterInstance(this.serviceName, {
        ip: this.ip,
        port: this.port,
      }, this.groupName);
      this.registered = false;
      console.log(`[Nacos] 已注销: ${this.serviceName}@${this.ip}:${this.port}`);
      return true;
    } catch (e) {
      console.error('[Nacos] 注销异常:', e.message);
      return false;
    }
  }

  async close() {
    await this.deregister();
  }
}

module.exports = { NacosRegistry };
