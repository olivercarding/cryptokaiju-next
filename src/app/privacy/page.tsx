// src/app/privacy/page.tsx
// The lists of services and browser storage come from src/lib/legal.ts, so
// the policy and the code are changed together.
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Shield } from 'lucide-react'
import Header from '@/components/layout/Header'
import CookieSettingsButton from '@/components/consent/CookieSettingsButton'
import { BROWSER_STORAGE, DATA_RECIPIENTS, PRIVACY_POLICY_UPDATED, formatLegalDate } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'What personal information CryptoKaiju collects, why, which services receive it, and the choices and rights you have.',
  alternates: { canonical: '/privacy/' },
}

const h2 = 'text-2xl font-bold text-kaiju-navy mb-4'
const h3 = 'text-xl font-semibold text-kaiju-navy mb-3 mt-6'
const p = 'text-gray-700 leading-relaxed mb-4'
const ul = 'list-disc list-outside text-gray-700 space-y-2 ml-6 mb-4'
const th = 'text-left align-top font-semibold text-kaiju-navy p-3 border-b-2 border-gray-200'
const td = 'align-top text-gray-700 p-3 border-b border-gray-100'
const link = 'text-kaiju-pink underline hover:text-kaiju-red'

export default function PrivacyPage() {
  const always = DATA_RECIPIENTS.filter(recipient => !recipient.needsConsent)
  const withConsent = DATA_RECIPIENTS.filter(recipient => recipient.needsConsent)

  return (
    <>
      <Header />

      <main className="text-kaiju-navy overflow-x-hidden">
        <section className="relative bg-gradient-to-br from-kaiju-navy via-kaiju-purple-dark to-kaiju-navy overflow-hidden pt-32 lg:pt-40 pb-16 lg:pb-20">
          <div className="relative z-10 max-w-7xl mx-auto px-6">
            <div className="mb-8">
              <Link href="/" className="inline-flex items-center gap-2 text-white hover:text-kaiju-pink transition-colors font-mono">
                <ArrowLeft className="w-4 h-4" />
                Back to Home
              </Link>
            </div>

            <div className="text-center">
              <div className="flex items-center justify-center gap-3 mb-6">
                <Shield className="w-8 h-8 text-kaiju-pink" />
                <h1 className="text-4xl md:text-5xl font-black text-white">Privacy Policy</h1>
              </div>
              <p className="text-xl text-white/90 max-w-3xl mx-auto">
                What we collect, why, who receives it, and the choices you have.
              </p>
              <p className="text-sm text-white/70 mt-4">Last updated: {formatLegalDate(PRIVACY_POLICY_UPDATED)}</p>
            </div>
          </div>
        </section>

        <section className="bg-gradient-to-br from-kaiju-light-pink to-white py-20 px-6">
          <div className="max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl border-2 border-gray-100 space-y-10">
              <section>
                <h2 className={h2}>Who we are</h2>
                <p className={p}>
                  CryptoKaiju is a trading name of Big Monster Ltd, a company based in the United Kingdom. We are the
                  data controller for the personal information described here, and we handle it under the UK General
                  Data Protection Regulation (UK GDPR) and the Data Protection Act 2018.
                </p>
                <p className={p}>
                  In short: you can browse this site without giving us your name or email. We only ask for personal
                  details when you want a Kaiju posted to you. There are no accounts, and we never see or store card
                  details.
                </p>
              </section>

              <section>
                <h2 className={h2}>1. What we collect and why</h2>

                <h3 className={h3}>1.1 When you ask us to post a Kaiju</h3>
                <p className={p}>The delivery form asks for:</p>
                <ul className={ul}>
                  <li>your name, email address and, if you give it, phone number</li>
                  <li>your delivery address and any delivery instructions</li>
                </ul>
                <p className={p}>
                  We save these with your wallet address, the payment transaction and the Kaiju being sent. We use them
                  to deliver your order and to contact you about it. The legal basis is our contract with you.
                </p>

                <h3 className={h3}>1.2 When you connect a wallet</h3>
                <p className={p}>
                  We see your public wallet address. We use it to show the Kaiju you own, to let you mint, and to match
                  a delivery payment to your order. The legal basis is our contract with you. We never have access to
                  your private keys or funds.
                </p>

                <h3 className={h3}>1.3 When you visit</h3>
                <p className={p}>
                  Like every website, our servers receive your IP address, browser and device details, and the pages
                  you request. We use these to deliver the site, to limit abuse, and to count visits and measure page
                  speed. That counting uses no cookies and does not follow you across other sites. The legal basis is
                  our legitimate interest in running a secure, working website.
                </p>

                <h3 className={h3}>1.4 Only if you accept cookies</h3>
                <p className={p}>
                  If you choose &ldquo;Accept&rdquo; on the cookie banner, Google Analytics and X (Twitter) set cookies
                  to measure visits and how our adverts perform. Nothing is loaded from them unless you accept. The
                  legal basis is your consent, which you can withdraw at any time in{' '}
                  <CookieSettingsButton className={link} />.
                </p>

                <h3 className={h3}>1.5 Blockchain records</h3>
                <p className={p}>
                  Minting and payments happen on the public Ethereum blockchain. Wallet addresses, amounts and times
                  are visible to anyone, are not controlled by us, and cannot be changed or deleted.
                </p>
              </section>

              <section>
                <h2 className={h2}>2. Who receives your information</h2>
                <p className={p}>
                  We do not sell your personal information. We share it only with the services that help us run the
                  site and deliver orders:
                </p>
                <RecipientTable recipients={always} />

                <h3 className={h3}>Only if you accept cookies</h3>
                <RecipientTable recipients={withConsent} />

                <p className={p}>
                  We may also share information if the law requires it, to protect our rights or prevent fraud, or
                  with a buyer if the business is sold or merged.
                </p>
              </section>

              <section>
                <h2 className={h2}>3. Transfers outside the UK</h2>
                <p className={p}>
                  Several of these services are based in, or store data in, the United States and other countries.
                  Where personal information leaves the UK we rely on UK adequacy decisions or on contract terms
                  approved for international transfers.
                </p>
              </section>

              <section>
                <h2 className={h2}>4. How long we keep it</h2>
                <ul className={ul}>
                  <li>
                    <strong>Order records:</strong> 7 years, to meet tax and legal requirements.
                  </li>
                  <li>
                    <strong>Server logs and visit statistics:</strong> for the periods set by our host.
                  </li>
                  <li>
                    <strong>Google Analytics data (if you accepted cookies):</strong> for the period set in our Google
                    Analytics account, which Google limits to 14 months.
                  </li>
                  <li>
                    <strong>Items stored in your browser:</strong> see the table in section 7.
                  </li>
                  <li>
                    <strong>Blockchain records:</strong> permanently; they are outside our control.
                  </li>
                </ul>
              </section>

              <section>
                <h2 className={h2}>5. Security</h2>
                <p className={p}>
                  The site is served over an encrypted connection, access to order records is limited to the people
                  who need it to fulfil orders, and payments are checked against the blockchain before an order is
                  accepted. No system is perfectly secure, so we cannot promise absolute security.
                </p>
              </section>

              <section>
                <h2 className={h2}>6. Your rights</h2>
                <p className={p}>Under UK data protection law you can ask us to:</p>
                <ul className={ul}>
                  <li>give you a copy of the personal information we hold about you</li>
                  <li>correct information that is wrong or incomplete</li>
                  <li>delete your information, where the law does not require us to keep it</li>
                  <li>restrict or stop a particular use of your information</li>
                  <li>give you your information in a form you can take elsewhere</li>
                </ul>
                <p className={p}>
                  You can also withdraw consent to cookies at any time. To use any of these rights, email us at the
                  address in section 11. We cannot change or delete anything recorded on a public blockchain.
                </p>
              </section>

              <section id="cookies" className="scroll-mt-32">
                <h2 className={h2}>7. Cookies and browser storage</h2>
                <p className={p}>
                  The first time you visit we ask whether we may use measurement and advertising cookies. They stay
                  off unless you accept, rejecting is one click, and the site works the same either way. You can
                  change your mind at any time:
                </p>
                <p className="mb-6">
                  <CookieSettingsButton className="rounded-lg border-2 border-kaiju-navy px-5 py-2.5 text-sm font-bold text-kaiju-navy hover:bg-kaiju-navy hover:text-white transition-colors" />
                </p>
                <p className={p}>This is everything the site keeps in your browser:</p>
                <div className="overflow-x-auto mb-4">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr>
                        <th scope="col" className={th}>What</th>
                        <th scope="col" className={th}>Why</th>
                        <th scope="col" className={th}>Kept for</th>
                        <th scope="col" className={th}>Needs your consent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {BROWSER_STORAGE.map(item => (
                        <tr key={item.name}>
                          <td className={`${td} font-semibold`}>{item.name}</td>
                          <td className={td}>{item.purpose}</td>
                          <td className={td}>{item.kept}</td>
                          <td className={td}>{item.needsConsent ? 'Yes' : 'No, the site needs it to do what you asked'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section>
                <h2 className={h2}>8. Children</h2>
                <p className={p}>
                  Our services are not intended for anyone under 18, and we do not knowingly collect personal
                  information from children. If you believe a child has given us personal information, please contact
                  us and we will remove it.
                </p>
              </section>

              <section>
                <h2 className={h2}>9. Links to other sites</h2>
                <p className={p}>
                  We link to other services, such as OpenSea, Discord, X, Instagram and our newsletter on Substack.
                  What you do there is covered by their privacy policies, not this one.
                </p>
              </section>

              <section>
                <h2 className={h2}>10. Changes to this policy</h2>
                <p className={p}>
                  When we change this policy we update the date at the top of the page. If a change affects how we use
                  information you have already given us, we will say so clearly on the site.
                </p>
              </section>

              <section>
                <h2 className={h2}>11. Contact us</h2>
                <div className="bg-kaiju-light-pink rounded-xl p-6">
                  <p className={p}>For any privacy question, to use your rights, or to make a complaint:</p>
                  <div className="space-y-2 text-gray-700">
                    <p>
                      <strong>Email:</strong>{' '}
                      <a href="mailto:info@cryptokaiju.io" className={link}>
                        info@cryptokaiju.io
                      </a>
                    </p>
                    <p>
                      <strong>Company:</strong> Big Monster Ltd (trading as CryptoKaiju)
                    </p>
                    <p>
                      <strong>Address:</strong> 35 Sandileigh Avenue, Hale, Altrincham, WA15 8AT, United Kingdom
                    </p>
                  </div>
                  <div className="mt-4 p-4 bg-white rounded-lg">
                    <p className="text-sm text-gray-600">
                      <strong>Right to complain:</strong> if you are unhappy with how we have handled your
                      information, you can complain to the UK Information Commissioner&apos;s Office at{' '}
                      <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer" className={link}>
                        ico.org.uk
                      </a>
                      .
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </section>
      </main>
    </>
  )
}

function RecipientTable({ recipients }: { recipients: typeof DATA_RECIPIENTS }) {
  return (
    <div className="overflow-x-auto mb-4">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            <th scope="col" className={th}>Service</th>
            <th scope="col" className={th}>What we use it for</th>
            <th scope="col" className={th}>What it receives</th>
          </tr>
        </thead>
        <tbody>
          {recipients.map(recipient => (
            <tr key={recipient.name}>
              <td className={`${td} font-semibold`}>{recipient.name}</td>
              <td className={td}>{recipient.purpose}</td>
              <td className={td}>{recipient.receives}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
