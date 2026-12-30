// src/components/shared/PolaroidCard.tsx
'use client'

// A polaroid-style card holding a short looping animation.
//
// The video is not part of the page's first load: until the card scrolls into
// view only its poster frame (a small image) is fetched. It then plays muted,
// with a button to pause it. Visitors who asked for reduced motion get the
// poster and the same button to start it themselves.

import { useEffect, useRef, useState } from 'react'
import { motion, useInView } from 'framer-motion'
import { Pause, Play } from 'lucide-react'
import { useVideoFormat } from '@/lib/hooks/useVideoFormat'
import { prefersReducedMotion } from '@/lib/motion'

export interface StepVideo {
  /** MP4 (H.264): plays everywhere. */
  mp4: string
  /** WebM with a transparent background, for browsers that can show it. */
  webm?: string
  /** A still frame, shown until the video has loaded. */
  poster: string
}

interface VideoPolaroidCardProps {
  step: number
  title: string
  description: string
  video: StepVideo
  backgroundColor: string
  rotation?: string
  /** Milliseconds to wait, once in view, before starting. */
  startDelay?: number
}

export default function VideoPolaroidCard({
  step,
  title,
  description,
  video,
  backgroundColor,
  rotation = '0deg',
  startDelay = 0,
}: VideoPolaroidCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef(null)
  const isInView = useInView(containerRef, { once: true })
  const { isSafari } = useVideoFormat()
  // Sources are attached on the client only, when the video is wanted.
  const [wanted, setWanted] = useState(false)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!isInView || prefersReducedMotion()) return
    const timeout = setTimeout(() => setWanted(true), startDelay)
    return () => clearTimeout(timeout)
  }, [isInView, startDelay])

  useEffect(() => {
    if (!wanted) return
    const element = videoRef.current
    if (!element) return
    element.load()
    element.play().catch(() => setPlaying(false))
  }, [wanted])

  const toggle = () => {
    const element = videoRef.current
    if (!wanted) {
      setWanted(true)
      return
    }
    if (!element) return
    if (element.paused) element.play().catch(() => setPlaying(false))
    else element.pause()
  }

  return (
    <motion.div
      ref={containerRef}
      style={{ rotate: rotation }}
      whileHover={{ y: -4, rotate: '0deg' }}
      transition={{ duration: 0.3 }}
      className="relative w-[320px] sm:w-[340px] bg-kaiju-white border-[3px] border-kaiju-light-gray rounded-[18px] pt-6 pb-6 px-4 shadow-xl hover:shadow-2xl transition-shadow duration-300"
    >
      <span
        aria-hidden="true"
        className="absolute -top-4 -left-4 w-12 h-12 flex items-center justify-center rounded-full bg-kaiju-white border-[3px] border-kaiju-light-gray text-lg font-bold z-10 shadow-lg"
      >
        {step}
      </span>

      <div className={`h-80 w-full mb-4 rounded-[12px] overflow-hidden ${backgroundColor} relative`}>
        <video
          ref={videoRef}
          loop
          muted
          playsInline
          preload="none"
          poster={video.poster}
          aria-hidden="true"
          tabIndex={-1}
          className="w-full h-full object-cover"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          {/* WebM first so browsers that can show its transparent background pick it; Safari gets the MP4. */}
          {wanted && video.webm && !isSafari && <source src={video.webm} type="video/webm" />}
          {wanted && <source src={video.mp4} type="video/mp4" />}
        </video>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/20 to-transparent h-16 rounded-b-[12px]" />

        <button
          type="button"
          onClick={toggle}
          aria-label={`${playing ? 'Pause' : 'Play'} animation: ${title}`}
          className="absolute bottom-2 right-2 w-11 h-11 flex items-center justify-center rounded-full bg-kaiju-navy/80 text-white hover:bg-kaiju-navy focus-visible:bg-kaiju-navy transition-colors"
        >
          {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>

      <div className="text-center p-5">
        <h3 className="text-xl font-extrabold mb-2 uppercase tracking-tight text-kaiju-navy leading-tight">
          <span className="sr-only">Step {step}: </span>
          {title}
        </h3>
        <p className="text-sm text-kaiju-navy/70 leading-relaxed">{description}</p>
      </div>
    </motion.div>
  )
}
