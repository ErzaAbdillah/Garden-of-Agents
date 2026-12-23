import { useLayoutEffect, useState, type RefObject } from 'react'

const IMAGE_WIDTH = 1280
const IMAGE_HEIGHT = 720
const POSITION_X = 0.5
const POSITION_Y = 0.42

export interface ScenePoint {
  x: number
  y: number
}

interface CoverMetrics {
  width: number
  height: number
  renderedWidth: number
  renderedHeight: number
  offsetX: number
  offsetY: number
}

function getCoverMetrics(width: number, height: number): CoverMetrics {
  const scale = Math.max(width / IMAGE_WIDTH, height / IMAGE_HEIGHT)
  const renderedWidth = IMAGE_WIDTH * scale
  const renderedHeight = IMAGE_HEIGHT * scale

  return {
    width,
    height,
    renderedWidth,
    renderedHeight,
    offsetX: (width - renderedWidth) * POSITION_X,
    offsetY: (height - renderedHeight) * POSITION_Y,
  }
}

function remapIntoVisibleRange(valuePct: number, startPct: number, endPct: number) {
  if (endPct - startPct >= 92) {
    return valuePct
  }

  const pad = Math.min(6, (endPct - startPct) * 0.12)
  const start = startPct + pad
  const end = endPct - pad
  return start + (valuePct / 100) * (end - start)
}

export function useCoverScene(stageRef: RefObject<HTMLElement | null>) {
  const [backdrop, setBackdrop] = useState({ width: 0, height: 0 })
  const [stageClip, setStageClip] = useState('inset(0)')

  useLayoutEffect(() => {
    const update = () => {
      const backdropNode = document.querySelector('.garden-backdrop')
      const box = backdropNode?.getBoundingClientRect()
      if (!box) {
        return
      }
      setBackdrop({ width: box.width, height: box.height })

      const stageBox = stageRef.current?.getBoundingClientRect()
      if (!stageBox) {
        return
      }

      const top = Math.max(stageBox.top, 0)
      const right = Math.max(window.innerWidth - stageBox.right, 0)
      const bottom = Math.max(window.innerHeight - stageBox.bottom, 0)
      const left = Math.max(stageBox.left, 0)
      setStageClip(`inset(${top}px ${right}px ${bottom}px ${left}px)`)
    }

    update()
    const observer = new ResizeObserver(update)
    const backdropNode = document.querySelector('.garden-backdrop')
    if (backdropNode) {
      observer.observe(backdropNode)
    }
    if (stageRef.current) {
      observer.observe(stageRef.current)
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update)
    }
  }, [stageRef])

  const toViewportPoint = (xPct: number, yPct: number): ScenePoint => {
    const metrics = getCoverMetrics(backdrop.width, backdrop.height)
    const visibleXStart = (-metrics.offsetX / metrics.renderedWidth) * 100
    const visibleXEnd = ((metrics.width - metrics.offsetX) / metrics.renderedWidth) * 100
    const mappedX = remapIntoVisibleRange(xPct, visibleXStart, visibleXEnd)
    const mappedY = yPct

    return {
      x: metrics.offsetX + (mappedX / 100) * metrics.renderedWidth,
      y: metrics.offsetY + (mappedY / 100) * metrics.renderedHeight,
    }
  }

  return { size: backdrop, toViewportPoint, stageClip }
}
