// Demo publication. Original sample articles for the Tollhouse demo site.
export type Article = { slug: string; title: string; dek: string; author: string; date: string; body: string[] };

export const PUBLICATION = {
  name: "The Harmattan Review",
  tagline: "Long reads on markets, cities and the people who build them.",
};

export const ARTICLES: Article[] = [
  {
    slug: "lagos-market-prices",
    title: "What a tomato costs in Lagos, and why it changes by the hour",
    dek: "A week with the women who set prices at Mile 12 market.",
    author: "Adaeze Okafor",
    date: "2026-11-28",
    body: [
      "At four in the morning the trucks from the north are already in. By five, a basket of tomatoes has had three prices. The first is the one the driver hopes for. The second is the one the market women agree among themselves. The third is the one a restaurant buyer pays when they arrive late.",
      "Nobody writes these prices down. They live in a dozen phone calls and a shared sense of how far the trucks came, how much rain fell in Kano, and how many buyers are walking the rows. A price list printed at dawn would be wrong by seven.",
      "That is the problem every food app in the city runs into. The data exists, but it is held by people, and it moves faster than any scraper. The apps that work pay market leaders to report prices twice a day. The ones that do not pay simply copy each other.",
      "See also: [Who owns the bus route?](/articles/danfo-routes) and [The cost of light](/articles/cost-of-light).",
    ],
  },
  {
    slug: "danfo-routes",
    title: "Who owns the bus route?",
    dek: "Lagos's yellow buses run on a map nobody drew.",
    author: "Tunde Bakare",
    date: "2026-11-21",
    body: [
      "There is no official map of the danfo network. There are routes, fares and stops, and every conductor knows them, but the knowledge sits in people rather than in a database.",
      "Several start-ups have tried to map it. The most accurate map came from riders paid a small fee for every route they recorded, checked against each other. When the fees stopped, the map went stale within months.",
      "Good data about a city has a cost. Someone has to walk the route. If the people who collect it are never paid, the data stops being collected.",
      "See also: [What a tomato costs in Lagos](/articles/lagos-market-prices).",
    ],
  },
  {
    slug: "cost-of-light",
    title: "The cost of light",
    dek: "How a street of shops shares one generator, and one bill.",
    author: "Ngozi Eze",
    date: "2026-11-14",
    body: [
      "On Adeniji Street, eleven shops run off one diesel generator. The tailor pays for two hours, the phone repairer for six, the barber for whatever the day needs. Each owner keeps a tally in an exercise book, and at the end of the month the totals are compared and argued over.",
      "The system works because everyone can see the meter and everyone knows everyone. It is small, local and trusted, and it settles every month without a bank.",
      "Pay for what you use, settle often, and make the record easy to check: the rule the street settled on is close to the rule that makes small online payments work.",
      "See also: [Selling a sentence](/articles/selling-a-sentence).",
    ],
  },
  {
    slug: "selling-a-sentence",
    title: "Selling a sentence",
    dek: "Writers are being read more than ever, mostly by machines that never pay.",
    author: "Adaeze Okafor",
    date: "2026-11-07",
    body: [
      "Our server logs tell an odd story. Human readers are flat. Requests from AI crawlers have grown tenfold in a year. They read every article, every archive page, every correction. None of them pays, and few of them send readers back.",
      "Blocking them outright is tempting, but it cuts a publication out of the places where people now ask questions. Letting them in for free means the reporting that costs money to produce funds someone else's product.",
      "The middle path is a toll: machines may read, but they pay per page, and they say who they are. A human or company has to stand behind every crawler, so a bad actor cannot simply spin up a thousand new ones.",
      "See also: [Who owns the bus route?](/articles/danfo-routes).",
    ],
  },
  {
    slug: "harmattan-season",
    title: "Harmattan season",
    dek: "Dust, cold mornings, and the economics of a hazy sky.",
    author: "Tunde Bakare",
    date: "2026-10-31",
    body: [
      "Every December the dry wind arrives from the Sahara and the sky over the coast turns the colour of weak tea. Flights are delayed, lips crack, and the price of shea butter quietly rises.",
      "Airlines lose money to visibility, clinics see more coughs, and the people selling face masks and lip balm see their best month of the year.",
      "See also: [The cost of light](/articles/cost-of-light) and [What a tomato costs in Lagos](/articles/lagos-market-prices).",
    ],
  },
];

export const bySlug = (slug: string) => ARTICLES.find((a) => a.slug === slug);

export function toMarkdown(a: Article) {
  return `# ${a.title}\n\n_${a.dek}_\n\nBy ${a.author} · ${a.date} · ${PUBLICATION.name}\n\n${a.body.join("\n\n")}\n`;
}
