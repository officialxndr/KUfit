import {
  BookOpen, CalendarRange, Compass, Dumbbell, HeartPulse, LayoutDashboard, Settings, Target, UtensilsCrossed, type LucideIcon,
} from 'lucide-react-native';

/**
 * The searchable help shown in Settings under "How it works". Written by hand, so when a feature
 * changes, change its entry here too.
 */
export interface GuideEntry {
  title: string;
  body: string;
  /** Words someone might search for that aren't in the title or body. */
  keywords?: string;
  /** Optional extra pointers. */
  tips?: string[];
}

export interface GuideSection {
  key: string;
  label: string;
  icon: LucideIcon;
  intro: string;
  entries: GuideEntry[];
}

export const GUIDE: GuideSection[] = [
  {
    key: 'basics',
    label: 'Getting around',
    icon: Compass,
    intro: 'Where things are and the quick ways to reach them.',
    entries: [
      {
        title: 'The four places',
        body: 'Today, Food, Train and Body are at the bottom. Each has a few pages, and the words under its title switch between them. Stats is always the last one.',
        keywords: 'navigation sections tabs switch dashboard workout health move',
      },
      {
        title: 'The plus button',
        body: 'The big plus logs food, weighs you in or starts a workout. What it offers changes a little depending on where you are.',
        keywords: 'fab quick add shortcut',
      },
      {
        title: 'Goals',
        body: 'The target button at the top opens all your goals, with a tab each for weight, food and training.',
        keywords: 'goal target aim',
      },
      {
        title: 'Settings',
        body: 'Tap your photo at the top. Each line opens a small page, and the search box finds anything in there.',
        keywords: 'profile preferences options',
      },
      {
        title: 'Refreshing',
        body: 'Pull down on any main page to reload it.',
        keywords: 'reload update pull',
      },
    ],
  },
  {
    key: 'today',
    label: 'Today',
    icon: LayoutDashboard,
    intro: 'Your day on one page.',
    entries: [
      {
        title: 'Calories left',
        body: 'The big number is what you have left to eat. It counts your meals and, if you want, adds back what you burned. Over your target it shows how far over instead.',
        keywords: 'remaining budget calories ring macros',
      },
      {
        title: 'Meal blocks',
        body: 'Each meal is a block, wider when it has more calories in it. Tap a block to add to that meal.',
        keywords: 'breakfast lunch dinner snacks',
      },
      {
        title: 'Up next',
        body: 'The workout that’s next in your routine, ready to start. If one is running, it takes you back to it.',
        keywords: 'routine template start',
      },
      {
        title: 'Stats',
        body: 'Food, training and weight together, for a week, a month, a year or any dates you pick.',
        keywords: 'reports trends charts history',
      },
      {
        title: 'Widgets',
        body: 'On iPhone, hold an empty spot on the home screen, tap the plus or Edit, and search for Hale. There’s one each for food, workouts and body, plus one with all three. They use your colors and update when you leave the app.',
        keywords: 'widget home screen lock screen ios glance',
      },
    ],
  },
  {
    key: 'food',
    label: 'Food',
    icon: UtensilsCrossed,
    intro: 'Logging what you eat, quickly.',
    entries: [
      {
        title: 'Logging food',
        body: 'Tap a meal, search, pick the food and set the amount. The bars under the amount show how it fits into your day before you add it.',
        keywords: 'add eat meal diary serving quantity',
      },
      {
        title: 'Where foods come from',
        body: 'Things you logged before come first, then a built-in set of basics, then Open Food Facts, a big open database of products.',
        keywords: 'database search results source off',
      },
      {
        title: 'Barcodes',
        body: 'Tap the scan button next to search and point the camera at the code.',
        keywords: 'scan camera upc ean',
      },
      {
        title: 'New foods',
        body: 'Can’t find it? Make it yourself. Type the numbers or take a photo of the nutrition label and they fill in.',
        keywords: 'custom food create label ocr scan nutrition facts',
      },
      {
        title: 'AI, if you want it',
        body: 'AI can read harder labels and guess a whole meal from a photo. It runs on your phone after a download, or on a service you connect. It’s off until you turn it on in Settings.',
        keywords: 'gemma model vision estimate photo cloud api',
      },
      {
        title: 'Quick add',
        body: 'Just a number of calories, with macros if you know them.',
        keywords: 'calories manual fast',
      },
      {
        title: 'Recipes',
        body: 'Add the ingredients, say how many servings it makes, and log it by the serving. Give a serving a weight and you can log it in grams too.',
        keywords: 'cook ingredients combine',
      },
      {
        title: 'Weigh a recipe',
        body: 'Open a recipe and pick “Weigh as I make it”. The ring closes as you pour and turns green when it’s right on, or amber when it’s past. Tap any ingredient to weigh it next, in any order. Things that go in whole, like a chicken thigh, can weigh whatever they weigh. For soup or pasta pick “Weigh my portion”: weigh the pot once, then your bowl. What’s left stays on the recipe as leftovers.',
        keywords: 'scale bluetooth portion batch leftovers bowl pot servings',
      },
      {
        title: 'Saved meals',
        body: 'Save a meal you eat often from its menu, then log all of it at once.',
        keywords: 'repeat copy favorite',
      },
      {
        title: 'Favorites',
        body: 'Tap the star on any food or recipe to keep it at hand.',
        keywords: 'star regular recent',
      },
      {
        title: 'Water',
        body: 'Turn it on in Settings under Water. It shows up under your meals.',
        keywords: 'hydration drink',
      },
      {
        title: 'Kitchen scale',
        body: 'Connect a Bluetooth scale and the amount follows what’s on it. Etekcity’s nutrition scales are known to work.',
        keywords: 'weigh grams bluetooth etekcity',
      },
      {
        title: 'Stats',
        body: 'Calories, macros and any nutrient you follow, over time. Add nutrients under Goals, Food.',
        keywords: 'trends fiber sodium vitamins charts',
      },
    ],
  },
  {
    key: 'exercises',
    label: 'Exercises',
    icon: BookOpen,
    intro: 'More than a thousand, each with a demo.',
    entries: [
      {
        title: '3D demos',
        body: 'A figure shows the movement with the muscles it works lit up. Drag to turn it around. The demos work offline.',
        keywords: 'animation muscles rotate',
      },
      {
        title: 'Finding one',
        body: 'Search by name or equipment, or filter by muscle and equipment.',
        keywords: 'search filter machine cable',
      },
      {
        title: 'One side at a time',
        body: 'Where it makes sense, like curls and lunges, you can set an exercise to one at a time, and each set gets a left and a right row. You pick which side goes first.',
        keywords: 'unilateral single arm leg side',
      },
      {
        title: 'How weight is counted',
        body: 'For dumbbells, type what’s in one hand. Hale doubles it when adding up what you lifted. You can change that per exercise.',
        keywords: 'load per side volume dumbbell kettlebell',
      },
      {
        title: 'Cable attachments',
        body: 'Pick a rope, a bar or another handle on cable exercises. Each keeps its own history and records.',
        keywords: 'rope bar handle pulley',
      },
      {
        title: 'Notes to yourself',
        body: 'A coaching note stays on the exercise and shows up every time you do it. A plain note belongs to one workout.',
        keywords: 'cue technique reminder',
      },
      {
        title: 'Your own',
        body: 'Make an exercise the list doesn’t have. You can delete the ones you made, but not the built-in ones.',
        keywords: 'custom create delete',
      },
    ],
  },
  {
    key: 'workout',
    label: 'During a workout',
    icon: Dumbbell,
    intro: 'What’s on the screen while you train.',
    entries: [
      {
        title: 'Starting',
        body: 'Tap play on one of your workouts, use the plus for an empty one, or start from Today.',
        keywords: 'begin session template',
      },
      {
        title: 'Logging a set',
        body: 'Type the weight and reps, then check it off. The gray numbers are from last time, and you can bring them all in at once.',
        keywords: 'weight reps previous ghost check',
      },
      {
        title: 'Rest',
        body: 'The timer starts when you check off a set. Skip it, or change the length for one exercise in its menu or for one set by tapping the set number. If your phone is locked you get a notification.',
        keywords: 'timer countdown vibration',
      },
      {
        title: 'Warm-up and plates',
        body: 'Warm up suggests lighter sets on the way to your first one. Plates shows what to put on each side of the bar.',
        keywords: 'warmup calculator barbell',
      },
      {
        title: 'Swapping',
        body: 'Machine taken? Swap shows exercises for the same muscles. It only changes today’s workout.',
        keywords: 'replace substitute alternative',
      },
      {
        title: 'Heavier next time',
        body: 'When you finished every set last time, a quiet line suggests a little more weight. You can turn it off in Settings.',
        keywords: 'progressive overload suggestion hint increase',
      },
      {
        title: 'Supersets',
        body: 'Link two or more exercises and Hale takes you back and forth, resting after each round.',
        keywords: 'circuit pair group',
      },
      {
        title: 'Lock screen and watch',
        body: 'On iPhone the workout shows on the lock screen. With an Apple Watch you can log sets, see rest and track heart rate from your wrist.',
        keywords: 'live activity dynamic island apple watch',
      },
      {
        title: 'Finishing',
        body: 'You get a recap with any new personal bests. The workout goes to History, where you can still fix a set.',
        keywords: 'summary end discard edit',
      },
    ],
  },
  {
    key: 'plans',
    label: 'Workouts and routines',
    icon: CalendarRange,
    intro: 'Setting up what you do.',
    entries: [
      {
        title: 'Making a workout',
        body: 'Name it, add exercises, and set sets, reps and rest. Drag to change the order.',
        keywords: 'template build create edit',
      },
      {
        title: 'Ready-made ones',
        body: 'Pick a starter workout and it becomes yours to change.',
        keywords: 'preset starter template',
      },
      {
        title: 'Versions',
        body: 'Keep an A and a B version of the same workout. Hale offers the one you haven’t done lately.',
        keywords: 'variation variant alternate',
      },
      {
        title: 'Routines',
        body: 'Put workouts in the order you do them, and Today always knows which one is next.',
        keywords: 'rotation split schedule program',
      },
      {
        title: 'History',
        body: 'Every workout by month, with a calendar. Tap one to see or fix its sets.',
        keywords: 'past log calendar',
      },
      {
        title: 'Stats and records',
        body: 'What you lifted, sets per muscle and personal bests over time. Each exercise has its own page too, with an estimated best single.',
        keywords: 'volume 1rm pr progress chart',
      },
    ],
  },
  {
    key: 'body',
    label: 'Body',
    icon: HeartPulse,
    intro: 'Weight, measurements and what you’re made of.',
    entries: [
      {
        title: 'Weighing in',
        body: 'The thin line is the scale, the thick one is your trend. The dotted part is where you’re heading.',
        keywords: 'weight log trend projection',
      },
      {
        title: 'Milestones',
        body: 'Steps on the way to your goal weight, with a date for each. Add your own, like a weight to reach or a day to be ready for.',
        keywords: 'progress projection goal date',
      },
      {
        title: 'Measurements',
        body: 'Tap a ring on the figure to log that spot. Turn the list on to type several at once.',
        keywords: 'waist chest arms tape size',
      },
      {
        title: 'Bluetooth tape',
        body: 'A Renpho tape fills in each spot as you measure.',
        keywords: 'renpho smart tape',
      },
      {
        title: 'Ideal sizes',
        body: 'Target sizes worked out from your wrist, for a balanced look.',
        keywords: 'proportions golden ratio',
      },
      {
        title: 'Body fat',
        body: 'From a DEXA scan, calipers, or a tape measure with the U.S. Navy formula. Between scans Hale estimates from your weight.',
        keywords: 'composition lean mass dexa navy skinfold calipers',
      },
      {
        title: 'Photos',
        body: 'Compare two progress photos side by side, or share your progress as a picture.',
        keywords: 'before after progress share',
      },
      {
        title: 'Your phone’s health app',
        body: 'Bring in weigh-ins, steps and heart rate. It never replaces something you typed yourself.',
        keywords: 'apple health connect healthkit sync import',
      },
    ],
  },
  {
    key: 'goals',
    label: 'Goals',
    icon: Target,
    intro: 'What the numbers are based on.',
    entries: [
      {
        title: 'Weight',
        body: 'Lose, hold or gain, as a weight or a body fat percentage. Pick a date or a pace, and Hale tells you if it’s too fast.',
        keywords: 'goal date rate pace body fat',
      },
      {
        title: 'Calories',
        body: 'Hale works out what you burn from your size, age and how active you are. After a few weeks it can use your own logs, which is more accurate.',
        keywords: 'tdee maintenance adaptive formula bmr',
      },
      {
        title: 'Macros',
        body: 'Set protein, carbs and fat. Change one and the others make room. Lock one to keep it still.',
        keywords: 'protein carbs fat split ratio lock',
      },
      {
        title: 'Eating back what you burn',
        body: 'Off to start with. Turn it on in Settings and active calories are added to your day.',
        keywords: 'active calories exercise watch',
      },
      {
        title: 'Phases',
        body: 'Plan a cut, a bulk or a break with dates and its own targets. While it’s running, those are the ones that count.',
        keywords: 'cycle block plan',
      },
    ],
  },
  {
    key: 'app',
    label: 'The app itself',
    icon: Settings,
    intro: 'Making it yours and keeping it safe.',
    entries: [
      {
        title: 'Colors',
        body: 'Four themes and any accent color, in Settings under Look and feel. On iPhone the app icon can match.',
        keywords: 'theme dark light accent appearance icon',
      },
      {
        title: 'Reminders',
        body: 'To weigh in, measure, train or log food. The food one stays quiet if you already logged something.',
        keywords: 'notifications alerts schedule',
      },
      {
        title: 'Private',
        body: 'What you log stays on this phone. No account and no tracking. Food searches go to Open Food Facts, photos only leave if you connect your own AI service, and label scans and update checks send a few technical details.',
        keywords: 'privacy data offline account',
      },
      {
        title: 'Backups',
        body: 'Save a file with everything in it, and open it on this phone or a new one. Do this now and then, because there’s no other copy.',
        keywords: 'export import restore merge',
      },
      {
        title: 'Home server',
        body: 'If you run Home Assistant, the Hale Hub add-on can keep a copy too.',
        keywords: 'sync hub mcp self hosted',
      },
      {
        title: 'Erase everything',
        body: 'In Settings under Your data. There’s no way back, so save a backup first.',
        keywords: 'wipe delete reset',
      },
      {
        title: 'Help and feedback',
        body: 'Take the tour again, report a problem or suggest something, all from Settings.',
        keywords: 'bug report idea tour support coffee',
      },
    ],
  },
];
