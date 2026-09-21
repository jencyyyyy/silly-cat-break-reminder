// Asset-Driven Silly Cat Metadata Registry
// Every asset's natural pose establishes its valid entrance, positioning, and exit trajectory.

import ceilingHangImg from '../assets/cat/cat_ceiling_hang.webp';
import sideClimbImg from '../assets/cat/cat_side_climb.webp';
import stretchImg from '../assets/cat/cat_stretch.webp';

export const CAT_ASSETS = [
  // 1. CEILING HANG - dangling paws, drops in from the top
  {
    id: 'ceiling-hang',
    name: '1. Ceiling Drop (Dangling Paws)',
    src: ceilingHangImg,
    naturalPose: 'vertical-hang',
    width: 130,
    screenPosition: 'top-right',
    containerClasses: 'top-0 right-24 items-center',
    entranceClass: 'anim-top-drop',
    exitClass: 'exit-top-drop',
    idleMotionClass: 'animate-sway',
    bubble: {
      placement: 'below',
      pointerDirection: 'top',
    },
    quotes: [
      "Get up. Stretch those legs.",
      "Screen break time. I mean it.",
      "Still sitting there? Get up already.",
      "Dangling here until you stand up.",
    ],
    drinkReaction: "There you go. Much better.",
    snoozeReaction: (mins) => `Fine. ${mins} more minute${mins === 1 ? '' : 's'}. Then up.`,
    awayMessage: "Take your time. I'll just hang here.",
    backReaction: "There you are. Back to it, then.",
  },

  // 2. SIDE CLIMB - paws up, climbing the edge of the screen
  {
    id: 'side-climb',
    name: '2. Side Edge Climb & Peek',
    src: sideClimbImg,
    naturalPose: 'wall-cling',
    width: 125,
    screenPosition: 'right-edge',
    containerClasses: 'top-28 right-8 items-start',
    entranceClass: 'anim-side-peek',
    exitClass: 'exit-side-peek',
    idleMotionClass: 'animate-breathe',
    bubble: {
      placement: 'left',
      pointerDirection: 'right',
    },
    quotes: [
      "Off the screen for a minute. Go on.",
      "Your eyes need a break. So does your back.",
      "Climbed all the way over here to remind you: get up.",
      "Look away from the screen. Look at me instead.",
    ],
    drinkReaction: "Good. Keep moving.",
    snoozeReaction: (mins) => `${mins} minute${mins === 1 ? '' : 's'}. I'll be watching.`,
    awayMessage: "No rush. I'll keep an eye on your desk.",
    backReaction: "Good, you're back. Let's go.",
  },

  // 3. FULL STRETCH - low stretch pose, front paws forward
  {
    id: 'full-stretch',
    name: '3. Bottom Edge Full Stretch',
    src: stretchImg,
    naturalPose: 'bottom-standing',
    width: 175,
    screenPosition: 'bottom-right',
    containerClasses: 'bottom-4 right-24 flex-col-reverse items-center',
    entranceClass: 'anim-bottom-rise',
    exitClass: 'exit-bottom-rise',
    idleMotionClass: 'animate-breathe',
    bubble: {
      placement: 'above',
      pointerDirection: 'bottom',
    },
    quotes: [
      "This is how you're supposed to stretch. Copy me.",
      "Get up and move around for a bit.",
      "Sitting too long isn't good for either of us.",
      "Time for a screen break. Stand up, stretch, walk around.",
    ],
    drinkReaction: "That's the idea. Nice and loose now.",
    snoozeReaction: (mins) => `Alright, ${mins} minute${mins === 1 ? '' : 's'}. Don't forget though.`,
    awayMessage: "Go on, stretch it out. I'm not going anywhere.",
    backReaction: "Look who's back. Nice work.",
  },
];

export const SNOOZE_REPEAT_QUOTES = [
  "You still haven't gotten up.",
  "Get up. Stretch those legs.",
  "Second reminder. Time to move.",
  "Come on, just stand up for a minute.",
  "Still watching. Still waiting. Get up.",
];
