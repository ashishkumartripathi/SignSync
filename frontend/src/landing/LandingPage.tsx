import { Suspense } from 'react'
import Reveal from '../components/Reveal'
import { Section, SectionHead } from '../components/Section'
import LiveDemo from './LiveDemo'
import Nav from './Nav'
import DatasetLab from './sections/DatasetLab'
import Features from './sections/Features'
import FinalCTA from './sections/FinalCTA'
import Footer from './sections/Footer'
import Hero from './sections/Hero'
import HowItWorks from './sections/HowItWorks'
import Limitations from './sections/Limitations'
import Problem from './sections/Problem'
import ReferenceVocabulary from './sections/ReferenceVocabulary'
import Solution from './sections/Solution'
import Technology from './sections/Technology'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ivory">
      <Nav />
      <main id="main">
        <Hero />
        <Problem />
        <Solution />
        <ReferenceVocabulary />
        <HowItWorks />

        <Section id="demo" tone="card" className="border-y border-line">
          <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:items-start lg:gap-14">
            <div className="lg:sticky lg:top-28">
              <SectionHead
                eyebrow="Try it live"
                index="04b"
                title={
                  <>
                    The real engine,
                    <br />
                    <span className="italic text-accent">not a mock-up</span>.
                  </>
                }
                intro="Upload an image or switch on your camera. Every prediction, confidence score, and rejection below comes directly from your local FastAPI backend."
              />
              <ul className="mt-7 grid gap-2.5">
                {[
                  'No pre-recorded sample outputs or scripted captions',
                  'No-hand and uncertain frames fail closed explicitly',
                  'API failures display verbatim rather than falling back',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[0.85rem] text-ivory-muted">
                    <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <Reveal delay={0.06}>
              <Suspense fallback={<div className="card h-[360px] animate-pulse bg-surface" />}>
                <LiveDemo />
              </Suspense>
            </Reveal>
          </div>
        </Section>

        <Features />
        <Technology />
        <Limitations />
        <DatasetLab />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  )
}
