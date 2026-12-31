// src/content/faq.ts
// Every question and answer on the FAQ page. The page shows this list and the
// structured data for search engines is built from the same list, so the two
// cannot drift apart.
//
// Answers are small pieces of HTML. Only these tags are allowed, because they
// are the ones search engines accept in an FAQ answer: p, ul, li, strong, em,
// a (with href) and div. A test checks this.

import { CONTACT_EMAIL, DISCORD_URL, FOUNDED_YEAR, OPENSEA_COLLECTION_URL, X_URL } from '@/content/site'

export type FaqIcon = 'help' | 'shield' | 'zap' | 'package' | 'card'

export interface FaqItem {
  question: string
  /** HTML, limited to the tags listed at the top of this file. */
  answer: string
}

export interface FaqSection {
  title: string
  icon: FaqIcon
  items: FaqItem[]
}

/**
 * @param minted How many Kaiju exist, as a phrase such as "more than 1,600",
 *   read from the blockchain. null when it could not be read: the answers are
 *   then worded without a figure, never with a guessed one.
 */
export function faqSections(minted: string | null): FaqSection[] {
  return [
    {
      title: "How CryptoKaiju Work",
      icon: 'help',
      items: [
        {
          question: "What is CryptoKaiju and how does it work?",
          answer: [
            `<p>CryptoKaiju is a pioneering NFT project launched in 2018 that bridges the physical and digital worlds by combining high-quality collectible toys with blockchain technology.</p>`,
            `<p><strong>Each CryptoKaiju consists of two interconnected parts:</strong></p>`,
            `<p><strong>Physical Collectible:</strong> High-quality vinyl or plush toys containing a tamper-resistant NFC (Near Field Communication) chip embedded in the foot. These aren't cheap 3D printed toys – they're properly molded collectibles made from premium materials with a 3-4 month development process.</p>`,
            `<p><strong>Digital NFT:</strong> An ERC-721 token on Ethereum containing unique metadata like name, traits, batch, and description. The NFT stores all the characteristics that make each Kaiju special.</p>`,
            `<p><strong>The Connection:</strong> The NFC chip's unique serial number is locked to the physical toy and referenced in the NFT's metadata, creating an unbreakable link between the two. You can scan the chip with your smartphone to verify authenticity and view the Kaiju's blockchain record.</p>`,
            `<p><strong>Why It Matters:</strong> This solves major problems in collectibles – proving authenticity and preventing counterfeiting. The blockchain provides immutable proof of provenance and ownership.</p>`,
            minted
              ? `<p>Released in limited batches of 100-300 pieces since ${FOUNDED_YEAR}, ${minted} Kaiju have been minted so far. Each is unique with varying rarity levels. Beyond collecting, Kaiju holders get early access to new releases, Sandbox gaming assets, and exclusive community experiences.</p>`
              : `<p>Kaiju have been released in limited batches of 100-300 pieces since ${FOUNDED_YEAR}. Each is unique with varying rarity levels. Beyond collecting, Kaiju holders get early access to new releases, Sandbox gaming assets, and exclusive community experiences.</p>`,
          ].join(''),
        },
        {
          question: "What Happens if I Remove the tag from my Kaiju?",
          answer: [
            `<p>The physical tag on the foot of the Kaiju collectible serves as a smart certificate of authenticity (COA) and links to a smart contract and the corresponding non-fungible token.</p>`,
            `<p>The tags have been purposely built to be tamper resistant and thus removal or cutting of the tag will stop it from being "scannable" and hinder your ability to prove the provenance and authenticity of your collectible.</p>`,
            `<p>We've only ever had one person do this and they were a Bitcoin SV fan, so it says it all!</p>`,
          ].join(''),
        },
        {
          question: "What do I Need to Interact With my Kaiju?",
          answer: [
            `<p>To use all features of CryptoKaiju you will need to be able to scan the NFC tag on the bottom of the Kaiju's foot and will need:</p>`,
            `<ul><li>An NFC enabled device such as a smart phone, or tablet</li><li>An internet connection to access the Kaiju explorer/ an Ethereum block explorer</li></ul>`,
          ].join(''),
        },
        {
          question: "Do I Need an Ethereum Address for CryptoKaiju?",
          answer: [
            `<p>To mint a Kaiju you will need an Ethereum wallet capable of storing a Non Fungible Token (NFT).</p>`,
            `<p>If you do not have one, the connect window can make one for you when you sign in with an email address, Google, Apple or a passkey.</p>`,
          ].join(''),
        },
      ],
    },
    {
      title: "Collecting & Trading",
      icon: 'shield',
      items: [
        {
          question: "How many Kaiju will be minted?",
          answer: [
            `<p>CryptoKaiju have been released in different batches since 2018, typically a batch contains 2 different designs or colour ways, there tends to be 100 - 300 Kaiju in each release.</p>`,
            `<p>At the moment, there is no fixed supply, but these toys are scarce, we do not envisage suddenly creating 10,000 anytime soon!</p>`,
            minted
              ? `<p>So far, <strong><a href="${OPENSEA_COLLECTION_URL}">${minted} Kaiju have been minted</a></strong>.</p>`
              : `<p>You can see every Kaiju minted so far <strong><a href="${OPENSEA_COLLECTION_URL}">on OpenSea</a></strong>.</p>`,
          ].join(''),
        },
        {
          question: "Are Some Kaiju Rarer Than Others?",
          answer: [
            `<p>Yes!</p>`,
            `<p>Some batch sizes are smaller than others, for example, Genesis was limited to 125 pcs. Within most batches there tends to be a more common colourway too.</p>`,
            `<p>As all Kaiju NFTs have different traits, some are rarer than others.</p>`,
            `<p>There are several collaborations including CryptoKaiju produced with The Sacramento Kings as well as prototypes that are extremely rare and hard to find.</p>`,
          ].join(''),
        },
        {
          question: "How Do I Know if my Kaiju is Rare?",
          answer: [
            `<p>Within each batch of Kaiju there are chase characters which are released in limited amounts, making them scarcer than others. For example, within the Sushi batch there were only 5 Mr Wasabi, and with our 2nd release there was a significantly smaller amount of Ethereum figures compared to the Bitcoin version.</p>`,
            `<p>In addition to this, some traits are more unique than others.</p>`,
            `<p>You can find out more information about the traits of your Kaiju by visiting our collection page on <a href="${OPENSEA_COLLECTION_URL}">OpenSea</a>.</p>`,
          ].join(''),
        },
        {
          question: "What Makes my Kaiju Unique?",
          answer: [
            `<p>Each Kaiju is unique and is made up of several different fields which you can see in the NFT metadata:</p>`,
            `<div><p><strong>Name -</strong> Each Kaiju has a unique name. some of them are named after celebrities or people who've made important contributions to the development of encryption/ decentralised technology (Lots are named after singers in bands or rappers).</p>` +
              `<p><strong>D.O.B -</strong> Sometimes this is unique, sometimes it's the mint date.</p>` +
              `<p><strong>Batch -</strong> Batch refers to the batch that the Kaiju was released in (Genesis for example)</p>` +
              `<p><strong>Colour -</strong> Refers to the colour of the figure. We use the term "Colour" pretty loosely, but it is always used to differentiate between the toy within the batch.</p>` +
              `<p><strong>Skill/ Class -</strong> Normally used to define the personality of the Kaiju.</p>` +
              `<p><strong>A Description</strong> - Explains the Kaiju's interests and personality.</p>` +
              `<p><strong>NFC ID -</strong> Each NFC ID is unique (Scan the foot of your physical Kaiju to check this out.)</p></div>`,
          ].join(''),
        },
        {
          question: "How do I Trade?",
          answer: [
            `<p>Crypto Kaiju are comprised of 2 parts which link together to prove that each is authentic and unique.</p>`,
            `<p>Currently, to trade your Kaiju You would have to trade both the physical toy and the corresponding NFT token. We recommend only trading with a party who you trust, or using a 3rd party escrow.</p>`,
            `<p>In the future we hope to launch a platform that simplifies this process and makes trading more secure and easier for owners.</p>`,
            `<p>The best place to trade is via our <a href="${DISCORD_URL}">Discord</a>!</p>`,
          ].join(''),
        },
      ],
    },
    {
      title: "Utility & Experience",
      icon: 'zap',
      items: [
        {
          question: "What's the Utility?",
          answer: [
            `<p>The obvious answer is that you get a super cute NFT and a great small run vinyl toy to sit on your desk/ shelf while being able to prove you actually own it!</p>`,
            `<p>But being a Kaiju holder is so much more than that, we are constantly developing new and interesting ways to build experiences that our community will enjoy, many of our toys come with Sandbox assets which will be playable when we develop our Land and Kaiju owners always get first dibs on new releases including merch that comes with Metaverse enabled wearables.</p>`,
            `<p>We're a small, tight-knit community that is organically growing, there's no artificial hype, no shadiness, no BS, it's all about the love of the product.</p>`,
          ].join(''),
        },
        {
          question: "What Else can my Kaiju do?",
          answer: [
            `<p>We are committed to building new and exciting experiences that link physical toys to the digital world:</p>`,
            `<ul><li>Some Kaiju include assets that let you play with/as them in decentralised worlds such as The Sandbox.</li><li>Kaiju holders are given early access to new releases and merchandise</li></ul>`,
          ].join(''),
        },
        {
          question: "Take my Money Please, Wen Mint?",
          answer: [
            `<p>Woah Nelly, hold your horses! We sell a few different batches every year. Follow us on social, join our Discord and Newsletter and you'll know when we are doing a drop. When we have Kaiju available.</p>`,
          ].join(''),
        },
        {
          question: "Is This a rug? Sounds Too Good to be True!",
          answer: [
            `<p>We get it, there's been a lot of false promises in the space and we've seen a lot of companies try to make toys and not deliver.(There are some lovely ones who have though, go check them out!)</p>`,
            `<p>We definitely aren't going to rug you, we've been doing this since 2018 and have always delivered! We are completely doxed and have nothing to hide.</p>`,
          ].join(''),
        },
      ],
    },
    {
      title: "Product Quality",
      icon: 'package',
      items: [
        {
          question: "Are These Just Cheap 3D Printed Toys?",
          answer: [
            `<p>Nope, and we agree 3D printed stuff never looks as good! Kaiju are properly molded and made from high quality vinyl in factories that conform to proper testing and employment laws to ensure we are as ethical as possible.</p>`,
            `<p>The same applies to our plush toys, we work with only the best factories, using the softest plush we can get our hands on.</p>`,
            `<p>The development process for a Kaiju design takes 3-4 months and this is shown in the quality of the product.</p>`,
          ].join(''),
        },
        {
          question: "Are CryptoKaiju suitable for children?",
          answer: [
            `<p>No, CryptoKaiju are adult collectibles intended for display purposes, they are developed to be purchased and enjoyed by adults only. We do not recommend giving them to children.</p>`,
          ].join(''),
        },
      ],
    },
    {
      title: "Orders & Payments",
      icon: 'card',
      items: [
        {
          question: "What Payment Methods are Accepted on the Site?",
          answer: [
            `<p>Minting and delivery are paid in ETH on Ethereum, from your own wallet.</p>`,
            `<p>If your wallet does not hold enough ETH, press &ldquo;Add funds&rdquo; when you mint. You can buy ETH with a credit or debit card through a payment provider (Coinbase, Stripe or Transak), or pay with crypto you hold on another network. A card provider may ask you to confirm who you are the first time you buy.</p>`,
          ].join(''),
        },
        {
          question: "How do I Contact the Team?",
          answer: [
            `<p>Email us at <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>, or message us on <a href="${DISCORD_URL}">Discord</a> or <a href="${X_URL}">X (Twitter)</a>.</p>`,
          ].join(''),
        },
        {
          question: "Can I get a Refund?",
          answer: [
            `<p>Due to the custom nature of the item, refunds will only be available on items that are:</p>`,
            `<ul><li>Not received by the customer.</li><li>Are delivered faulty, or damaged during delivery.</li></ul>`,
          ].join(''),
        },
        {
          question: "How Long Does Delivery Take?",
          answer: [
            `<p>Delivery depends on your location. We are based in the UK and typically expect an item to be received within 10 days of us mailing it, though this can be longer during busy periods (Holidays etc.)</p>`,
          ].join(''),
        },
      ],
    },
  ]
}

/** The same questions and answers as schema.org FAQPage data. */
export function faqStructuredData(sections: FaqSection[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: sections.flatMap(section =>
      section.items.map(item => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    ),
  }
}
