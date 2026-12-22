/**
 * Where every health number in the app comes from, shown on Settings > Where the numbers come from.
 * App Review (guideline 1.4.1) expects a source for each health calculation, so a new formula needs a line here.
 */
export interface HealthSource {
  /** The number as the app calls it. */
  title: string;
  /** What it does with your data, in plain words. */
  how: string;
  papers: { name: string; url: string }[];
}

const pubmed = (id: number) => `https://pubmed.ncbi.nlm.nih.gov/${id}/`;

export const HEALTH_SOURCES: { title: string; items: HealthSource[] }[] = [
  {
    title: 'Calories',
    items: [
      {
        title: 'Calories lying still',
        how: 'The Mifflin-St Jeor formula: your weight, height, age and sex.',
        papers: [{ name: 'Mifflin and others, 1990', url: pubmed(2305711) }],
      },
      {
        title: 'Calories on a normal day',
        how: 'That number times 1.2 to 1.9, by how active you say you are. Health agencies work out energy needs the same way, though their steps differ a little.',
        papers: [{ name: 'Human energy requirements, FAO and WHO', url: 'https://www.fao.org/4/y5686e/y5686e00.htm' }],
      },
      {
        title: 'Calories to lose or gain weight',
        how: 'Counts 7,700 calories for each kilogram, or 3,500 for each pound. Real bodies change more slowly over time.',
        papers: [
          { name: 'Wishnofsky, 1958', url: pubmed(13594881) },
          { name: 'Hall, 2008', url: pubmed(17848938) },
        ],
      },
      {
        title: 'A safe pace',
        how: 'Hale speaks up when a goal means losing more than 2 pounds (0.9 kg) a week.',
        papers: [{ name: 'Steps for losing weight, CDC', url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html' }],
      },
      {
        title: 'Calories burned in a workout',
        how: 'Your weight, the time, and how hard that kind of exercise usually is. A watch reading is used instead when there is one.',
        papers: [{ name: 'Compendium of Physical Activities, 2011', url: pubmed(21681120) }],
      },
    ],
  },
  {
    title: 'Body',
    items: [
      {
        title: 'Body fat from a tape measure',
        how: 'The U.S. Navy formula. In those studies it was usually within about 4 points of the real number.',
        papers: [
          { name: 'Hodgdon and Beckett, 1984, men', url: 'https://apps.dtic.mil/sti/pdfs/ADA143890.pdf' },
          { name: 'Hodgdon and Beckett, 1984, women', url: 'https://apps.dtic.mil/sti/pdfs/ADA146456.pdf' },
        ],
      },
      {
        title: 'Body fat from calipers',
        how: 'The Jackson-Pollock formulas, then Siri’s to turn density into body fat.',
        papers: [
          { name: 'Jackson and Pollock, 1978, men', url: pubmed(718832) },
          { name: 'Jackson, Pollock and Ward, 1980, women', url: pubmed(7402053) },
          { name: 'Siri, 1961', url: pubmed(8286893) },
        ],
      },
      {
        title: 'Body fat between measurements',
        how: 'Starts from your last measured number and counts any weight change since as fat. It drifts if you gain muscle, so measure again now and then.',
        papers: [],
      },
      {
        title: 'Body fat ranges',
        how: 'Essential, athletic, fitness, average and high, for men and women.',
        papers: [{ name: 'American Council on Exercise', url: 'https://www.acefitness.org/resources/everyone/tools-calculators/percent-body-fat-calculator/' }],
      },
      {
        title: 'BMI',
        how: 'Weight divided by height squared. It can’t tell muscle from fat.',
        papers: [{ name: 'About BMI, CDC', url: 'https://www.cdc.gov/bmi/about/index.html' }],
      },
      {
        title: 'FFMI',
        how: 'Like BMI, but only for the part of you that isn’t fat.',
        papers: [{ name: 'Kouri and others, 1995', url: pubmed(7496846) }],
      },
      {
        title: 'Ideal sizes',
        how: 'Old bodybuilding rules based on your wrist. They’re about looks and say nothing about health.',
        papers: [],
      },
    ],
  },
  {
    title: 'Heart',
    items: [
      {
        title: 'Heart-rate zones',
        how: 'Shares of your highest heart rate, taken as 220 minus your age. Yours can be quite different.',
        papers: [{ name: 'Target heart rates, American Heart Association', url: 'https://www.heart.org/en/healthy-living/fitness/fitness-basics/target-heart-rates' }],
      },
    ],
  },
];
