// src/components/layout/Header.tsx
'use client'

import { motion, useScroll, useTransform } from 'framer-motion'
import { useState, useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import HeaderConnectButton from '@/components/shared/HeaderConnectButton'
import { Twitter, Instagram, MessageCircle, Send, ChevronDown, User } from 'lucide-react'
import { CLOSED_PANEL, loopForever, scrollBehavior } from '@/lib/motion'

const MotionLink = motion.create(Link)

// A closed menu is taken out of the tab order and hidden from screen readers.
const CLOSED = CLOSED_PANEL

// The collection page carries the wallet interface, the largest script on the
// site. Fetching it ahead of time, as links normally do, would put that weight
// back on every page that shows the menu.
const prefetchFor = (href: string) => (href.startsWith('/my-kaiju') ? false : undefined)

// Social media links configuration
const socialLinks = [
  {
    name: 'X (Twitter)',
    icon: Twitter,
    url: 'https://x.com/CryptoKaijuIO',
    color: 'hover:text-blue-400'
  },
  {
    name: 'Instagram',
    icon: Instagram,
    url: 'https://instagram.com/cryptokaiju',
    color: 'hover:text-pink-400'
  },
  {
    name: 'Discord',
    icon: MessageCircle,
    url: 'https://discord.gg/yMZtRgTps8',
    color: 'hover:text-indigo-400'
  },
  {
    name: 'Telegram',
    icon: Send,
    url: 'https://t.me/Crypto_Kaiju',
    color: 'hover:text-blue-500'
  }
]

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState(false)
  const accountButtonRef = useRef<HTMLButtonElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const { scrollY } = useScroll()

  // Transform scroll into background opacity
  const backgroundOpacity = useTransform(scrollY, [0, 100], [0, 0.95])
  const blur = useTransform(scrollY, [0, 100], ['0px', '20px'])

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50)
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (isAccountDropdownOpen) {
        const target = event.target as Element
        if (!target.closest('[data-account-dropdown]')) {
          setIsAccountDropdownOpen(false)
        }
      }
    }

    // Escape closes whichever menu is open and puts focus back on its button.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (isAccountDropdownOpen) {
        setIsAccountDropdownOpen(false)
        accountButtonRef.current?.focus()
      }
      if (isMenuOpen) {
        setIsMenuOpen(false)
        menuButtonRef.current?.focus()
      }
    }

    window.addEventListener('scroll', handleScroll)
    document.addEventListener('click', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('scroll', handleScroll)
      document.removeEventListener('click', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isAccountDropdownOpen, isMenuOpen])

  const navItems = [
    { label: 'Mint', href: '/#hero' },
    { label: 'How It Works', href: '/#how' },
    { label: 'Kaijudex', href: '/kaijudex' },
    { label: 'Blog', href: '/blog' },
  ]

  const accountItems = [
    { label: 'My Collection', href: '/my-kaiju' },
    { label: 'NFT Lookup', href: '/nft' },
  ]

  // Navigation items are ordinary links, so they work without JavaScript and
  // search engines can follow them. The only thing added here is a smooth
  // scroll when the link points at a section of the page already open.
  const handleNavClick = (event: React.MouseEvent, href: string) => {
    setIsMenuOpen(false)

    const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
    if (plainClick && href.startsWith('/#') && window.location.pathname === '/') {
      const section = document.getElementById(href.slice(2))
      if (section) {
        event.preventDefault()
        setTimeout(() => section.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }), 100)
      }
    }
  }

  // Determine text color based on scroll position
  const textColor = isScrolled ? 'text-kaiju-navy' : 'text-white'
  const hoverColor = isScrolled ? 'hover:text-kaiju-pink' : 'hover:text-kaiju-pink-light'

  return (
    <>
      {/* Custom styles for mobile connect button and improved mobile experience */}
      <style jsx global>{`
        .connect-button-container {
          display: flex;
          align-items: center;
        }

        /* Mobile specific styling for connect button - minimal changes to preserve desktop appearance */
        @media (max-width: 768px) {
          .connect-button-container button {
            min-height: 44px !important;
            min-width: 100px !important;
            white-space: nowrap !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            font-size: 14px !important;
          }

          /* Ensure modal appears correctly on mobile */
          [data-rk] > div {
            z-index: 9999 !important;
          }

          /* Improve modal backdrop on mobile */
          [data-rk] [role="dialog"] {
            margin: 16px !important;
            max-width: calc(100vw - 32px) !important;
            max-height: calc(100vh - 32px) !important;
            border-radius: 16px !important;
          }

          /* Improve wallet option buttons in modal */
          [data-rk] button[data-testid] {
            padding: 16px !important;
            font-size: 16px !important;
            min-height: 60px !important;
            border-radius: 12px !important;
            margin-bottom: 8px !important;
          }

          /* Improve modal content spacing */
          [data-rk] [role="dialog"] > div {
            padding: 24px !important;
          }

          /* Fix wallet list spacing */
          [data-rk] [role="dialog"] > div > div {
            gap: 12px !important;
          }
        }
      `}</style>

      <motion.header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled ? 'py-3' : 'py-4'
        }`}
        style={{
          backdropFilter: blur,
          WebkitBackdropFilter: blur,
        }}
      >
        <motion.div
          className="absolute inset-0 bg-kaiju-white border-b border-kaiju-light-gray/20"
          style={{ opacity: backgroundOpacity }}
        />

        <div className="relative max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between">
            {/* Logo */}
            <MotionLink
              href="/"
              aria-label="CryptoKaiju home"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex items-center cursor-pointer"
            >
              <motion.div
                animate={{
                  y: [0, -2, 0],
                  rotate: [0, 1, 0, -1, 0]
                }}
                transition={{
                  duration: 4,
                  repeat: loopForever(),
                  ease: "easeInOut"
                }}
              >
                <Image
                  src="/images/cryptokaiju-logo.png"
                  alt="CryptoKaiju"
                  width={isScrolled ? 160 : 180}
                  height={isScrolled ? 80 : 90}
                  className="h-auto transition-all duration-300 hover:drop-shadow-lg"
                  priority
                />
              </motion.div>
            </MotionLink>

            {/* Desktop Navigation */}
            <nav aria-label="Main" className="hidden lg:flex items-center space-x-10">
              {navItems.map((item, index) => (
                <MotionLink
                  key={item.label}
                  href={item.href}
                  onClick={(event) => handleNavClick(event, item.href)}
                  className={`relative inline-block ${textColor} font-semibold transition-colors duration-300 ${hoverColor}`}
                  whileHover={{ y: -1 }}
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                >
                  {item.label}
                  <motion.div
                    className="absolute -bottom-1 left-0 h-0.5 bg-kaiju-pink"
                    initial={{ width: 0 }}
                    whileHover={{ width: '100%' }}
                    transition={{ duration: 0.3 }}
                  />
                </MotionLink>
              ))}

              {/* Account Dropdown */}
              <div className="relative" data-account-dropdown>
                <motion.button
                  ref={accountButtonRef}
                  type="button"
                  aria-expanded={isAccountDropdownOpen}
                  aria-controls="account-menu"
                  onClick={() => setIsAccountDropdownOpen(!isAccountDropdownOpen)}
                  className={`relative ${textColor} font-semibold transition-colors duration-300 ${hoverColor} flex items-center gap-1`}
                  whileHover={{ y: -1 }}
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: navItems.length * 0.1 }}
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                  Account
                  <ChevronDown aria-hidden="true" className={`w-4 h-4 transition-transform duration-200 ${isAccountDropdownOpen ? 'rotate-180' : ''}`} />
                  <motion.div
                    className="absolute -bottom-1 left-0 h-0.5 bg-kaiju-pink"
                    initial={{ width: 0 }}
                    whileHover={{ width: '100%' }}
                    transition={{ duration: 0.3 }}
                  />
                </motion.button>

                {/* Dropdown Menu */}
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={isAccountDropdownOpen ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  id="account-menu"
                  className={`absolute top-full right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden z-50 ${isAccountDropdownOpen ? 'visible pointer-events-auto' : `${CLOSED} pointer-events-none`}`}
                >
                  {accountItems.map((item, index) => (
                    <MotionLink
                      key={item.label}
                      href={item.href}
                      prefetch={prefetchFor(item.href)}
                      onClick={(event) => {
                        handleNavClick(event, item.href)
                        setIsAccountDropdownOpen(false)
                      }}
                      className="block w-full text-left px-4 py-3 text-kaiju-navy font-medium hover:bg-kaiju-light-pink hover:text-kaiju-pink transition-colors border-b border-gray-100 last:border-b-0"
                      whileHover={{ x: 4 }}
                      transition={{ duration: 0.2 }}
                    >
                      {item.label}
                    </MotionLink>
                  ))}
                </motion.div>
              </div>
            </nav>

            {/* Desktop Social Links + Connect Button + Mobile Menu */}
            <div className="flex items-center">
              {/* Subtle Separator */}
              <div className={`hidden lg:block w-px h-6 ${isScrolled ? 'bg-kaiju-navy/20' : 'bg-white/20'} mx-6`}></div>

              {/* Desktop Social Links */}
              <div className="hidden lg:flex items-center space-x-4 mr-6">
                {socialLinks.map((social, index) => (
                  <motion.a
                    key={social.name}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${textColor} ${social.color} transition-colors duration-300 p-2`}
                    whileHover={{ scale: 1.1, y: -1 }}
                    whileTap={{ scale: 0.95 }}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.5 + index * 0.1 }}
                    title={social.name}
                    aria-label={`CryptoKaiju on ${social.name} (opens in a new tab)`}
                  >
                    <social.icon className="w-5 h-5" aria-hidden="true" />
                  </motion.a>
                ))}
              </div>

              {/* Thirdweb Connect Button */}
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 }}
                className="connect-button-container mr-4"
              >
                <HeaderConnectButton />
              </motion.div>

              {/* Mobile Menu Button */}
              <motion.button
                ref={menuButtonRef}
                type="button"
                aria-label="Menu"
                aria-expanded={isMenuOpen}
                aria-controls="mobile-menu"
                className={`lg:hidden p-2 min-w-11 min-h-11 flex items-center justify-center ${textColor} ${hoverColor} transition-colors`}
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                whileTap={{ scale: 0.95 }}
              >
                <div aria-hidden="true" className="w-6 h-6 flex flex-col justify-center items-center">
                  <motion.span
                    className="w-full h-0.5 bg-current mb-1"
                    animate={isMenuOpen ? { rotate: 45, y: 2 } : { rotate: 0, y: 0 }}
                  />
                  <motion.span
                    className="w-full h-0.5 bg-current mb-1"
                    animate={isMenuOpen ? { opacity: 0 } : { opacity: 1 }}
                  />
                  <motion.span
                    className="w-full h-0.5 bg-current"
                    animate={isMenuOpen ? { rotate: -45, y: -2 } : { rotate: 0, y: 0 }}
                  />
                </div>
              </motion.button>
            </div>
          </div>

          {/* Mobile Menu - Improved for better readability */}
          <motion.nav
            id="mobile-menu"
            aria-label="Main"
            className={`lg:hidden overflow-hidden ${isMenuOpen ? 'visible' : CLOSED}`}
            initial={false}
            animate={isMenuOpen ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="pt-4 pb-6 space-y-4 bg-white/95 backdrop-blur-md rounded-lg mt-4 border border-kaiju-light-gray/30 shadow-xl">
              {/* Mobile Social Links */}
              <div className="flex items-center justify-center space-x-6 pb-4 border-b border-kaiju-light-gray/30 mx-6">
                {socialLinks.map((social, index) => (
                  <motion.a
                    key={social.name}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`text-kaiju-navy ${social.color} transition-colors duration-300 p-2`}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.95 }}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={isMenuOpen ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8 }}
                    transition={{ delay: index * 0.1 }}
                    title={social.name}
                    aria-label={`CryptoKaiju on ${social.name} (opens in a new tab)`}
                  >
                    <social.icon className="w-6 h-6" aria-hidden="true" />
                  </motion.a>
                ))}
              </div>

              {/* Mobile Navigation Items */}
              {navItems.map((item, index) => (
                <MotionLink
                  key={item.label}
                  href={item.href}
                  onClick={(event) => handleNavClick(event, item.href)}
                  className="block w-full text-left text-kaiju-navy font-semibold py-3 px-6 rounded-lg hover:bg-kaiju-light-pink hover:text-kaiju-pink transition-colors text-lg"
                  initial={{ opacity: 0, x: -20 }}
                  animate={isMenuOpen ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
                  transition={{ delay: index * 0.1 + 0.2 }}
                >
                  {item.label}
                </MotionLink>
              ))}

              {/* Mobile Account Section */}
              <div className="border-t border-kaiju-light-gray/30 mt-4 pt-4">
                <div className="px-6 mb-3">
                  <div className="flex items-center gap-2 text-kaiju-navy/70 text-sm font-medium">
                    <User className="w-4 h-4" aria-hidden="true" />
                    Account
                  </div>
                </div>
                {accountItems.map((item, index) => (
                  <MotionLink
                    key={item.label}
                    href={item.href}
                    prefetch={prefetchFor(item.href)}
                    onClick={(event) => handleNavClick(event, item.href)}
                    className="block w-full text-left text-kaiju-navy font-semibold py-3 px-8 rounded-lg hover:bg-kaiju-light-pink hover:text-kaiju-pink transition-colors text-lg"
                    initial={{ opacity: 0, x: -20 }}
                    animate={isMenuOpen ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
                    transition={{ delay: (navItems.length + index) * 0.1 + 0.3 }}
                  >
                    {item.label}
                  </MotionLink>
                ))}
              </div>
            </div>
          </motion.nav>
        </div>
      </motion.header>
    </>
  )
}