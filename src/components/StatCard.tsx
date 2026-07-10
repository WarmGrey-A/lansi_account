import React from 'react'
import styles from './StatCard.module.less'

interface Props {
  title: string
  value: string | number
  icon: React.ReactNode
  color: string
}

const StatCard: React.FC<Props> = ({ title, value, icon, color }) => (
  <div className={styles.statCard}>
    <div className={styles.iconBox} style={{ background: color }}>
      {icon}
    </div>
    <div>
      <p className={styles.title}>{title}</p>
      <p className={styles.value}>{value}</p>
    </div>
  </div>
)

export default StatCard
