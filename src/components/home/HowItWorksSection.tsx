// src/components/home/HowItWorksSection.tsx
'use client'

import PolaroidCard from '../shared/PolaroidCard'

interface Step {
  title: string
  description: string
  mediaSrc: string
  mediaType?: 'image' | 'video'
  backgroundColor: string
  mp4Fallback?: string // Add support for mp4 fallback
  // Legacy support
  imageSrc?: string
}

interface HowItWorksSectionProps {
  title?: string
  steps: Step[]
  rotations?: string[]
}

export default function HowItWorksSection({
  title = "How it works",
  steps,
  rotations = ['-3deg', '2deg', '-2deg']
}: HowItWorksSectionProps) {
  
  return (
    <section className="bg-kaiju-light-pink py-24 px-6" id="how">
      <div className="max-w-7xl mx-auto text-center">
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black mb-14 text-kaiju-navy leading-tight">{title}</h2>

        <div className="relative grid gap-10 md:grid-cols-3 justify-items-center">
          {steps.map((step, i) => (
            <PolaroidCard
              key={i}
              step={i + 1}
              title={step.title}
              description={step.description}
              mediaSrc={step.mediaSrc}
              mediaType={step.mediaType}
              backgroundColor={step.backgroundColor}
              rotation={rotations[i] || '0deg'}
              size="medium"
              mp4Fallback={step.mp4Fallback}
            />
          ))}
        </div>
      </div>
    </section>
  )
}