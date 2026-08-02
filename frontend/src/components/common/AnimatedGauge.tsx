import { motion } from 'motion/react'
import React from 'react'

interface AnimatedGaugeProps {
  value: number // 0-100
  size?: number // default 120
  strokeWidth?: number // default 8
  label?: string
  sublabel?: string
  color?: 'primary' | 'accent' | 'green' | 'amber' | 'red'
}

const colorMap = {
  primary: 'text-primary',
  accent: 'text-accent',
  green: 'text-emerald-500 dark:text-emerald-400',
  amber: 'text-amber-500 dark:text-amber-400',
  red: 'text-red-500 dark:text-red-400'
}

const bgColorMap = {
  primary: 'bg-primary/10',
  accent: 'bg-accent/10',
  green: 'bg-emerald-500/10 dark:bg-emerald-400/10',
  amber: 'bg-amber-500/10 dark:bg-amber-400/10',
  red: 'bg-red-500/10 dark:bg-red-400/10'
}

export const AnimatedGauge: React.FC<AnimatedGaugeProps> = ({
  value,
  size = 120,
  strokeWidth = 8,
  label,
  sublabel,
  color = 'primary'
}) => {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (value / 100) * circumference

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative">
        {/* Background circle glow */}
        <motion.div
          className={`absolute inset-0 rounded-full blur-2xl ${bgColorMap[color]} opacity-40`}
          animate={{
            opacity: [0.3, 0.5, 0.3],
            scale: [1, 1.1, 1]
          }}
          transition={{
            duration: 3,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          style={{ width: size, height: size }}
        />

        {/* SVG gauge */}
        <svg
          width={size}
          height={size}
          className="relative z-10"
        >
          {/* Background track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-muted opacity-20"
          />

          {/* Animated progress circle */}
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className={colorMap[color]}
            initial={{ strokeDashoffset: circumference }}
            whileInView={{
              strokeDashoffset
            }}
            transition={{
              duration: 1.2,
              ease: 'easeInOut'
            }}
            viewport={{ once: true }}
          />
        </svg>

        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.span
            className="text-2xl font-black text-foreground"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            viewport={{ once: true }}
          >
            {value}
          </motion.span>
          {sublabel && (
            <motion.span
              className="text-xs text-muted-foreground font-semibold mt-0.5"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.4 }}
              viewport={{ once: true }}
            >
              {sublabel}
            </motion.span>
          )}
        </div>
      </div>

      {label && (
        <motion.p
          className="text-xs text-muted-foreground text-center font-medium max-w-xs"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          viewport={{ once: true }}
        >
          {label}
        </motion.p>
      )}
    </div>
  )
}
