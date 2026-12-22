// The public student guides, as data. The pages are app/(main)/guides. Anyone can read
// them without logging in, and they are the only pages that load Google's ad code
// (see src/components/ads/AdSenseScript.tsx).
//
// To add a guide, add an entry here. It then shows up on /guides and in the sitemap.
// Keep what these say about offers and listings in line with src/lib/terms.ts.

export type GuideSection = {
  heading: string;
  paragraphs?: string[];
  list?: string[];
  after?: string;
};

export type Guide = {
  slug: string;
  title: string;
  description: string;
  updated: string; // YYYY-MM-DD
  intro: string[];
  sections: GuideSection[];
};

export const GUIDES: Guide[] = [
  {
    slug: 'buying-a-used-cycle',
    title: 'How to check a used cycle before you buy it',
    description: 'A ten-minute inspection for frame, wheels, brakes and gears, and how to turn what you find into a fair offer.',
    updated: '2026-12-22',
    intro: [
      'A used cycle is one of the most useful things you can buy on campus, and one of the easiest to get wrong. Most problems are cheap to fix. A few mean you should walk away. The trick is knowing which is which before you hand over the money.',
      'You do not need tools for this check. You need daylight, about ten minutes, and permission to take a short ride.',
    ],
    sections: [
      {
        heading: 'Start with the frame',
        paragraphs: [
          'The frame is the one part that is not worth repairing on an ordinary cycle, so look at it first. Run your fingers along the underside of the tubes and around every joint, especially where the front fork meets the frame. You are feeling for cracks, dents and ripples in the paint. A ripple behind the front fork often means the cycle has hit something hard.',
          'Light surface rust on bolts and the chain is normal in a cycle that has been parked outside. Rust that flakes or bubbles on the frame itself is not. If you find a crack or a bend, stop there, however low the price is.',
        ],
      },
      {
        heading: 'Wheels, tyres and brakes',
        list: [
          'Lift each wheel off the ground and spin it. Watch the gap between the rim and the brake pad. A small wobble can be adjusted at a repair shop. A big one may need a new wheel.',
          'Hold the wheel at the top and push it side to side. A clicking feeling means the hub bearings are loose or worn.',
          'Look at the side of the tyres as well as the tread. Cracked sidewalls mean the rubber is old, even if there is plenty of tread left.',
          'Squeeze each brake lever hard. It should stop well before it touches the handlebar, and the cycle should not roll when you push it.',
        ],
      },
      {
        heading: 'Chain, pedals and gears',
        paragraphs: [
          'Turn the pedals backwards and listen. A dry chain squeaks and only needs oil. A chain that skips or has stiff links needs replacing. If the teeth on the gears look like sharp hooks and not even bumps, the chain and gears are worn together and you will probably have to replace both.',
          'Hold a crank arm, not the pedal, and try to rock it towards the frame and away again. Movement there means the bottom bracket is worn. If the cycle has gears, shift through all of them while someone lifts the back wheel.',
        ],
      },
      {
        heading: 'Take it for a ride',
        paragraphs: [
          'Ride for a few minutes on a quiet road. Brake gently, then firmly. Let go of the pressure on the handlebar for a moment, without taking your hands off, and notice whether the cycle pulls to one side. Stand on the pedals once to see whether anything creaks or slips.',
          'Check the size too. When you sit on the saddle with the pedal at its lowest point, your knee should be slightly bent. A cycle that is too small is uncomfortable every single day, and no repair fixes that.',
        ],
      },
      {
        heading: 'Make sure it is theirs to sell',
        paragraphs: [
          'Cycles get stolen and resold, so ask where it came from. A bill is ideal, but many students will not have one. An old photo of them with the cycle, or the key to its lock, is a reasonable sign. Be careful if the seller cannot answer simple questions about it, or is in a great hurry.',
        ],
      },
      {
        heading: 'Turn what you found into an offer',
        paragraphs: [
          'Ask a nearby repair shop what the parts you noted would cost, and take that off what you were willing to pay. Telling the seller "both tyres and the brake pads need replacing" is much more convincing than just asking for a discount.',
          'On GoodsMandi an offer has to be at least 70% of the asking price. If the repairs would take the fair price below that, tell the seller what you found and let them decide whether to lower the price.',
        ],
      },
    ],
  },
  {
    slug: 'pricing-used-textbooks',
    title: 'How to price used textbooks and notes',
    description: 'What makes a used textbook worth more or less, when to sell it, and how to set a price that gets real offers.',
    updated: '2026-12-22',
    intro: [
      'Most used textbooks go unsold for one of two reasons: the price is too close to a new copy, or the listing leaves out the one detail the buyer needed. Both are easy to fix.',
    ],
    sections: [
      {
        heading: 'Find the real price of a new copy',
        paragraphs: [
          'The price printed on the back is not the number to compare with. Search online for what the book sells for today, because that is what your buyer will do. If a new copy sells for ₹600, nobody will pay ₹550 for a used one, whatever the cover says.',
        ],
      },
      {
        heading: 'Adjust for condition and edition',
        paragraphs: [
          'As a starting point, a clean copy of the current edition can reasonably be listed at around half to two-thirds of today\'s new price. Treat that as a rule of thumb and not a fixed rate, then adjust it:',
        ],
        list: [
          'Higher, if the book is on this semester\'s reading list, is hard to find, or looks nearly new.',
          'Lower, if there is heavy highlighting, a loose spine, water damage or missing pages.',
          'Much lower, if a newer edition has replaced it. Say so in the listing. Some buyers are happy with an older edition when the chapters have not changed much.',
          'Close to nothing, if the course no longer uses it. Try selling it in a bundle.',
        ],
      },
      {
        heading: 'Sell at the right time',
        paragraphs: [
          'Demand for a textbook is highest in the first two or three weeks of a semester, when students have just been given their reading lists. It drops once everyone has found a copy. If you are finishing a course now, photograph the books today and post them just before the next batch starts it.',
          'The opposite is useful if you are buying. The end of the exams is when people want books out of their room, so that is when prices are most flexible.',
        ],
      },
      {
        heading: 'Bundle by subject or semester',
        paragraphs: [
          'Selling six books one by one means six chats and six meet-ups. A bundle for one semester is easier for you and more useful to the buyer. Price it a little under the total of the separate prices, and list every title in the description so that people searching for one of them can find it.',
        ],
      },
      {
        heading: 'What to put in the listing',
        list: [
          'Full title, author, edition and year',
          'The course and semester you used it for',
          'An honest note on highlighting, handwriting and damage',
          'Photos of the cover, the spine, the edition page and one typical inside page',
        ],
        after: 'Your own handwritten notes are fine to sell. Photocopied or pirated books are not, because you do not have the right to sell them. Question papers that were leaked, answer keys and assignments written for someone else are not allowed on GoodsMandi at all.',
      },
      {
        heading: 'Leave room for offers',
        paragraphs: [
          'Buyers on GoodsMandi can offer as low as 70% of your asking price. If you list a book at ₹400, the lowest offer you can receive is ₹280. Choose an asking price where you would still be content with something in that range, and you will spend less time saying no.',
        ],
      },
    ],
  },
  {
    slug: 'buying-a-used-phone-or-laptop',
    title: 'Buying a used phone or laptop: what to test first',
    description: 'How to check for locks, stolen phones, tired batteries and hidden faults before you pay for used electronics.',
    updated: '2026-12-22',
    intro: [
      'Electronics can look perfect and still be unusable, because the worst problems are not on the outside. Do these checks in person, in front of the seller, before any money changes hands. An honest seller will not mind waiting fifteen minutes.',
    ],
    sections: [
      {
        heading: 'Phones: check the account lock first',
        paragraphs: [
          'If a phone is still linked to the previous owner\'s Apple or Google account, it can lock itself after a reset, and you may never get into it. Ask the seller to sign out of their account and reset the phone while you are there. Then start setting it up yourself. If it asks for the old owner\'s account or password, the lock is still on. Do not pay until that is sorted out.',
        ],
      },
      {
        heading: 'Phones: check it was not reported stolen',
        paragraphs: [
          'Dial *#06# to see the phone\'s IMEI number, which is its unique ID. Check that it matches the number on the box or the bill if the seller has them. In India you can look up an IMEI through the government\'s Sanchar Saathi website, sancharsaathi.gov.in, which shows whether a phone has been blocked. Walk away from a phone that is blocked, or whose numbers do not match.',
        ],
      },
      {
        heading: 'Phones: a five-minute test',
        list: [
          'Put in your own SIM card, make a call, and turn on mobile data.',
          'Drag an app icon slowly across the whole screen. If it drops, that part of the touchscreen is faulty.',
          'Open a plain white image and look for lines, dark patches or a yellow tint.',
          'Try both cameras, the speaker, the microphone, the fingerprint reader and every button.',
          'Plug in a charger and make sure it charges when you move the cable gently.',
          'Look up the battery health in Settings, if the phone shows it.',
        ],
      },
      {
        heading: 'Laptops: battery, keyboard and ports',
        list: [
          'Unplug it and use it for ten minutes. Watch how fast the percentage falls.',
          'On Windows, open Command Prompt and run powercfg /batteryreport. It saves a report that compares the battery\'s full charge now with its capacity when it was new. On a Mac, look under Battery in System Settings.',
          'Type every key in a blank document, and try each USB port with a pen drive.',
          'Open and close the lid slowly. A cracked hinge gets worse and can damage the screen.',
          'Check the Wi-Fi, webcam, speakers and headphone socket.',
          'Open the system information page and confirm that the processor, memory and storage match the listing.',
        ],
      },
      {
        heading: 'Watch for locks on laptops too',
        paragraphs: [
          'Restart the laptop and make sure it does not ask for a BIOS or firmware password. Be careful with one that says it is managed by a company or school, since it may belong to them. As with phones, ask the seller to sign out of their accounts and reset it in front of you.',
        ],
      },
      {
        heading: 'If you are the one selling',
        paragraphs: [
          'Back up what you want to keep, sign out of every account, then do a full factory reset. Deleting files by hand is not enough. Take out your SIM and memory cards. Keep the bill and the box if you have them, because they make the item easier to sell and prove it is yours.',
          'Mention every fault in the listing. A buyer who finds an unmentioned problem at the meet-up will usually leave, even if they could have lived with it.',
        ],
      },
    ],
  },
  {
    slug: 'meeting-safely-and-avoiding-scams',
    title: 'Meeting safely and avoiding payment scams',
    description: 'Where to meet, how to pay, and the common UPI and advance-payment tricks to recognise when you buy or sell second-hand.',
    updated: '2026-12-22',
    intro: [
      'Most campus deals are quick and friendly. The ones that go wrong tend to go wrong in the same few ways, so a couple of habits protect you from nearly all of them.',
    ],
    sections: [
      {
        heading: 'Choose the place and time',
        list: [
          'Meet in a busy, open place on campus during the day, such as outside the library or the canteen.',
          'Avoid hostel rooms, parking areas and anywhere off campus with someone you do not know.',
          'Take a friend along for anything expensive, and tell someone where you are going.',
          'Keep the arrangements in the app\'s chat, so there is a record of what you both agreed.',
        ],
      },
      {
        heading: 'Check first, then pay',
        paragraphs: [
          'Look at the item properly and test it before you pay. Do not let anyone rush you. "Someone else is coming in ten minutes" may be true, but it is also the most common way to stop a buyer from noticing a fault.',
          'Never pay in advance to hold an item, however small the amount. GoodsMandi does not handle payments, so we cannot get your money back. A seller who insists on a deposit from someone they have not met is not someone to deal with.',
        ],
      },
      {
        heading: 'UPI tricks to recognise',
        list: [
          'You never need your UPI PIN to receive money. If you are selling and the buyer asks you to enter your PIN or approve a request, you are about to pay them.',
          'You do not need to scan a QR code to receive money either. Scanning is for paying.',
          'A screenshot is not proof of payment. Open your own bank or UPI app and check that the money has arrived before you hand over the item.',
          'Be careful with "I sent too much by mistake, please send the rest back". Check your balance first. Usually nothing was sent.',
          'Nobody from GoodsMandi will ever ask for your password, a one-time code or your PIN.',
        ],
      },
      {
        heading: 'Signs that something is off',
        list: [
          'The price is far below what the item is worth, with no reason given.',
          'The seller will not send another photo or meet in person.',
          'They want to move the chat to another app straight away.',
          'The story changes when you ask a simple question.',
        ],
        after: 'One of these on its own may be innocent. Two together are a good reason to say no. You never owe anyone a deal.',
      },
      {
        heading: 'If something goes wrong',
        paragraphs: [
          'If you feel unsafe, leave. Your safety matters more than being polite. In an emergency in India, call 112.',
          'If you lost money to an online payment fraud, call the national cybercrime helpline on 1930 as soon as you can, or report it at cybercrime.gov.in, and tell your bank. The sooner you report it, the better the chance of stopping the transfer.',
          'Then report the person on GoodsMandi from their listing, profile or chat. Moderators review reports and can warn or ban accounts, which protects the next student too.',
        ],
      },
    ],
  },
  {
    slug: 'writing-a-listing-that-sells',
    title: 'How to write a listing that sells',
    description: 'Better photos, a clear title and an honest description: small changes that bring more offers and fewer wasted chats.',
    updated: '2026-12-22',
    intro: [
      'A good listing answers the buyer\'s questions before they have to ask. It takes about five minutes longer to write than a bad one, and it saves you from repeating the same answers in every chat.',
    ],
    sections: [
      {
        heading: 'Take photos near a window',
        paragraphs: [
          'Daylight makes more difference than an expensive phone. Put the item on a plain bedsheet or a clear desk near a window, turn the flash off and wipe the camera lens. You can add up to five photos, so give each one a job:',
        ],
        list: [
          'The whole item from the front. This is the one people see while browsing.',
          'The back or the side',
          'A label, model number or edition page',
          'A close-up of any damage',
          'What is included, such as the charger, box or bill',
        ],
        after: 'Use photos of the actual item, not pictures from a shopping site. Check the background as well, so you are not sharing an ID card, an address or someone else\'s face.',
      },
      {
        heading: 'Write a title people can search for',
        paragraphs: [
          'Put the brand, the type of item and one important detail in the title. "Study table, foldable, 2 x 3 ft" will be found by someone looking for a table. "Must see!! Urgent sale" will not.',
        ],
      },
      {
        heading: 'Cover the basics in the description',
        list: [
          'How old it is and how much it was used',
          'What works, and what does not',
          'What comes with it',
          'The size, for furniture, clothes and cycles',
          'Why you are selling, in a few words',
          'When you are usually free to meet',
        ],
        after: 'Here is an example: "Table lamp, bought in July last year, used for one semester. Works perfectly. Small scratch on the base, shown in photo 4. Bulb included. Selling because my new room has one. Free after 5 pm on weekdays."',
      },
      {
        heading: 'Mention faults early',
        paragraphs: [
          'It feels risky to point out a scratch, but it works in your favour. The people who contact you have already accepted it, so they are less likely to bargain at the meet-up. Hiding a known fault is also against the rules and can get you reported.',
        ],
      },
      {
        heading: 'Set a price you can explain',
        paragraphs: [
          'Look up what the item costs new today, then come down for its age and condition. Offers can be as low as 70% of your asking price, so an item listed at ₹1,000 can receive offers from ₹700. If you would never accept that, start a little higher, but do not start so high that nobody replies.',
        ],
      },
      {
        heading: 'Reply, and choose a backup',
        paragraphs: [
          'Interest is strongest in the first few days, so check your chats often. You do not have to take the highest offer. Someone who replies clearly and can meet tomorrow may be a better choice than someone who offers slightly more and keeps putting it off.',
          'When you accept an offer, you can also pick one backup buyer. If the first deal falls through, you will not have to start again.',
        ],
      },
    ],
  },
  {
    slug: 'moving-out-selling-hostel-room-items',
    title: 'Moving out? How to clear your room without the last-minute rush',
    description: 'A four-week plan for selling, giving away and packing hostel or PG room items at the end of the year.',
    updated: '2026-12-22',
    intro: [
      'At the end of every year, perfectly good buckets, lamps, mattresses and tables are left behind because nobody had time to sell them. A few weeks later, new students buy the same things at full price. Starting early is good for your wallet and for the person moving in.',
    ],
    sections: [
      {
        heading: 'Four weeks before: sort everything',
        paragraphs: [
          'Go through the room once and make four piles: take home, sell, give away and throw out. Be realistic about the first pile. If sending something home costs more than replacing it, it belongs in the second.',
          'Leave out anything that is not yours. Beds, chairs, fans and tables supplied by the hostel or your landlord cannot be sold, even if they have been in your room for years.',
        ],
      },
      {
        heading: 'Three weeks before: list the big things',
        paragraphs: [
          'Start with items that take longest to sell or are hardest to move, such as a mattress, a study table, a cooler or a cycle. Add measurements and say which floor you are on, because the buyer has to carry it. If you still need the item until your last exam, write the date it will be available.',
        ],
      },
      {
        heading: 'Two weeks before: bundle the small things',
        paragraphs: [
          'A bucket, a mug, hangers and an extension board are hardly worth a meet-up each. Together they make a useful starter set for a new student. One price and one meet-up suits both of you.',
        ],
        list: [
          'Study set: table lamp, bookshelf, pinboard and stationery',
          'Room set: bucket, mug, hangers, mirror and doormat',
          'Semester set: textbooks and notes for the same courses',
        ],
      },
      {
        heading: 'Clean it before you photograph it',
        paragraphs: [
          'Ten minutes with a damp cloth changes how much people will offer. Wash fabric items, wipe down plastic, and test anything electrical. If you are selling a kettle, an iron or a heater, check the wire for cuts and tell the buyer to check whether their hostel allows it.',
        ],
      },
      {
        heading: 'The final week: lower prices, then give away',
        paragraphs: [
          'Whatever has not sold by now is priced too high for the time you have left, so lower it. In the last two days, offer things for free to juniors, the hostel staff or a local charity that accepts them. Ask first, and only give what is clean and works.',
          'Old batteries, chargers and broken electronics should go to an e-waste collection point, not the dustbin.',
        ],
      },
      {
        heading: 'Buying instead?',
        paragraphs: [
          'If you are staying on, this is the best time of the year to buy. There is a lot on offer and sellers have a deadline. Make a list of what you need before you look, measure your room, and inspect mattresses and wooden furniture carefully for bedbugs and termites before you bring them in.',
        ],
      },
    ],
  },
];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}

// About 200 words a minute, never less than 1
export function readingMinutes(guide: Guide): number {
  const text = [
    ...guide.intro,
    ...guide.sections.flatMap((s) => [s.heading, ...(s.paragraphs ?? []), ...(s.list ?? []), s.after ?? '']),
  ].join(' ');
  return Math.max(1, Math.round(text.split(/\s+/).length / 200));
}

export function formatGuideDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
