// src/components/home/HowItWorksSection.tsx
'use client'

import PolaroidCard, { type StepVideo } from '../shared/PolaroidCard'

interface Step {
  title: string
  description: string
  video: StepVideo
  backgroundColor: string
}

interface HowItWorksSectionProps {
  title?: string
  steps: Step[]
  rotations?: string[]
}

// The cards start one after another rather than all at once.
const START_DELAYS = [0, 3000, 4000]

export default function HowItWorksSection({
  title = "How it works",
  steps,
  rotations = ['-3deg', '2deg', '-2deg']
}: HowItWorksSectionProps) {
  
  return (
    <section className="bg-kaiju-light-pink py-24 px-6" id="how" aria-labelledby="how-heading">
      <div className="max-w-7xl mx-auto text-center">
        <h2 id="how-heading" className="text-3xl sm:text-4xl lg:text-5xl font-black mb-14 text-kaiju-navy leading-tight">{title}</h2>

        <div className="relative grid gap-10 md:grid-cols-3 justify-items-center">
          {steps.map((step, i) => (
            <PolaroidCard
              key={step.title}
              step={i + 1}
              title={step.title}
              description={step.description}
              video={step.video}
              backgroundColor={step.backgroundColor}
              rotation={rotations[i] || '0deg'}
              startDelay={START_DELAYS[i] ?? 0}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
