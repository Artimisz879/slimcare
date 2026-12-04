/**
 * SlimCare general activity library — curated, original copy.
 *
 * This is a general wellness resource, not a prescription. Every entry is
 * low-impact and beginner-friendly on purpose: the audience is ordinary
 * weight-management patients, not gym athletes. Nothing here claims to burn
 * calories, treat a condition or replace clinic advice.
 *
 * The catalogue lives in code (not a table) so it is versioned with the app and
 * can be reviewed in a diff. `patient_activities` stores a snapshot of the
 * display fields for anything a patient recorded, so retiring or editing an
 * entry here never rewrites their history.
 */

export const ACTIVITY_CATEGORIES = [
  "WALKING",
  "STRETCHING",
  "LOW_IMPACT",
  "MOBILITY",
  "HOME",
] as const;

export type ActivityCategoryKey = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_DIFFICULTIES = ["GENTLE", "EASY", "MODERATE"] as const;

export type ActivityDifficultyKey = (typeof ACTIVITY_DIFFICULTIES)[number];

export const CATEGORY_LABELS: Record<ActivityCategoryKey, string> = {
  WALKING: "Walking",
  STRETCHING: "Stretching",
  LOW_IMPACT: "Low-impact",
  MOBILITY: "Mobility & flexibility",
  HOME: "Everyday movement",
};

export const DIFFICULTY_LABELS: Record<ActivityDifficultyKey, string> = {
  GENTLE: "Gentle",
  EASY: "Easy",
  MODERATE: "Moderate",
};

export interface Activity {
  /** Stable key. Stored on every patient record; never reuse or rename. */
  key: string;
  name: string;
  category: ActivityCategoryKey;
  difficulty: ActivityDifficultyKey;
  minutes: number;
  equipment: string[];
  summary: string;
  steps: string[];
  safety: string;
}

/** Shared stop-and-ask guidance, appended to every activity's safety note. */
export const SAFETY_BASELINE =
  "Stop if you feel chest pain, severe breathlessness, dizziness or faintness, and seek medical help. Follow any instructions your clinic or doctor has given you.";

export const ACTIVITIES: Activity[] = [
  // ---------------------------------------------------------------- WALKING
  {
    key: "walk-easy-15",
    name: "Easy-paced walk",
    category: "WALKING",
    difficulty: "GENTLE",
    minutes: 15,
    equipment: ["Comfortable shoes"],
    summary: "A relaxed walk at a pace where you can still chat comfortably.",
    steps: [
      "Start with 3 minutes at a slow, easy pace to warm up.",
      "Walk for 10 minutes at a pace that lets you talk in full sentences.",
      "Slow down for the last 2 minutes and finish with a few calf stretches.",
    ],
    safety:
      "Use flat, even ground and good lighting. In hot weather walk early morning or after sunset and carry water.",
  },
  {
    key: "walk-steady-30",
    name: "Steady 30-minute walk",
    category: "WALKING",
    difficulty: "MODERATE",
    minutes: 30,
    equipment: ["Comfortable shoes"],
    summary: "A longer walk at a brisk but still talkable pace.",
    steps: [
      "Walk slowly for the first 5 minutes.",
      "Pick up the pace for 20 minutes so your breathing deepens but you can still speak a sentence.",
      "Ease off for the final 5 minutes to cool down.",
    ],
    safety:
      "Build up to 30 minutes over a few weeks if you are new to walking. Stop and rest if you feel light-headed.",
  },
  {
    key: "walk-after-meal-10",
    name: "Short walk after a meal",
    category: "WALKING",
    difficulty: "GENTLE",
    minutes: 10,
    equipment: ["Comfortable shoes"],
    summary: "A gentle stroll around the house area after eating.",
    steps: [
      "Wait a few minutes after your meal.",
      "Walk slowly indoors or along your street for 8–10 minutes.",
      "Finish with an easy standing stretch for your calves.",
    ],
    safety:
      "Keep the pace comfortable. This is a light habit, not a training session.",
  },
  {
    key: "walk-indoor-mall",
    name: "Indoor walk (mall or covered walkway)",
    category: "WALKING",
    difficulty: "GENTLE",
    minutes: 20,
    equipment: ["Comfortable shoes"],
    summary: "A cool, flat and shaded option for hot or rainy days.",
    steps: [
      "Choose a loop with seating along the way.",
      "Walk at an easy pace for two laps, or 20 minutes in total.",
      "Sit and rest whenever you need to.",
    ],
    safety:
      "Watch for wet floors near entrances. Avoid crowded peak times if you use a walking aid.",
  },
  {
    key: "walk-park-25",
    name: "Park or neighbourhood loop",
    category: "WALKING",
    difficulty: "EASY",
    minutes: 25,
    equipment: ["Comfortable shoes", "Water bottle"],
    summary: "An outdoor loop with a little variety in pace.",
    steps: [
      "Walk 5 minutes slowly to warm up.",
      "Alternate 2 minutes a little faster with 3 minutes easy, for 15 minutes.",
      "Finish with 5 minutes easy walking and a calf and hamstring stretch.",
    ],
    safety:
      "Choose a route you know. Walk with a friend on quiet paths, and tell someone your route if you go alone.",
  },
  {
    key: "walk-treadmill-20",
    name: "Treadmill walk",
    category: "WALKING",
    difficulty: "EASY",
    minutes: 20,
    equipment: ["Treadmill"],
    summary: "A controlled indoor walk you can adjust at any moment.",
    steps: [
      "Start at a slow speed with a small incline for 3 minutes.",
      "Walk at a comfortable speed for 15 minutes, holding the rails only if needed for balance.",
      "Reduce the speed for the last 2 minutes.",
    ],
    safety:
      "Clip on the safety key and step on carefully. Skip the treadmill if you feel unsteady on your feet today.",
  },
  {
    key: "walk-stairs-gentle",
    name: "Gentle stair walking",
    category: "WALKING",
    difficulty: "MODERATE",
    minutes: 6,
    equipment: ["Sturdy handrail"],
    summary: "A few short flights at your own pace, using the handrail.",
    steps: [
      "Walk up one flight at a slow pace, using the handrail.",
      "Rest at the top until your breathing settles.",
      "Walk down carefully, then repeat 2–3 times.",
    ],
    safety:
      "Only use stairs with a solid handrail. Skip this on days when you feel dizzy or unsteady.",
  },
  {
    key: "walk-with-friend",
    name: "Walk and talk with a friend",
    category: "WALKING",
    difficulty: "EASY",
    minutes: 20,
    equipment: ["Comfortable shoes"],
    summary: "A social walk that makes the habit easier to keep.",
    steps: [
      "Agree on a short, safe route in advance.",
      "Walk for 20 minutes at a pace where you can talk comfortably.",
      "Add a couple of gentle stretches at the end.",
    ],
    safety:
      "Pick a time of day that suits the weather. Stop for any pain, cramp or breathlessness.",
  },
  {
    key: "walk-morning-cool",
    name: "Morning walk before the heat",
    category: "WALKING",
    difficulty: "EASY",
    minutes: 15,
    equipment: ["Comfortable shoes", "Water bottle", "Cap"],
    summary: "A short early walk that helps start the day gently.",
    steps: [
      "Walk for 15 minutes at an easy pace after a light drink of water.",
      "Keep to shade where possible.",
      "Finish with 2 minutes of slow walking and shoulder rolls.",
    ],
    safety:
      "In Malaysia's heat, avoid late mornings. Stop if you feel overheated and move to shade.",
  },

  // ------------------------------------------------------------- STRETCHING
  {
    key: "stretch-neck-shoulders",
    name: "Neck and shoulder release",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 5,
    equipment: [],
    summary: "Eases the stiffness that builds up from sitting or looking at a phone.",
    steps: [
      "Sit tall and slowly tilt your right ear toward your right shoulder, holding 20 seconds.",
      "Repeat on the left side.",
      "Roll both shoulders back 10 times, then forward 10 times.",
    ],
    safety:
      "Move slowly and only to a mild stretch, never into pain. Do not force your neck backward.",
  },
  {
    key: "stretch-upper-back",
    name: "Upper back stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 6,
    equipment: ["Chair"],
    summary: "Opens the chest and upper back after a long day.",
    steps: [
      "Sit upright in a chair with both feet flat on the floor.",
      "Clasp your hands behind your back and gently lift your chest, holding 20 seconds.",
      "Repeat 3 times, breathing steadily.",
    ],
    safety:
      "Keep the movement small. Stop if you feel pinching in the shoulder.",
  },
  {
    key: "stretch-side-body",
    name: "Standing side stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 5,
    equipment: [],
    summary: "Lengthens the sides of the body and helps posture.",
    steps: [
      "Stand with feet hip-width apart and arms relaxed.",
      "Reach your right arm overhead and lean gently left, holding 20 seconds.",
      "Swap sides and repeat twice each way.",
    ],
    safety:
      "Keep both feet planted. Skip if you have a shoulder injury until your doctor advises otherwise.",
  },
  {
    key: "stretch-calves",
    name: "Calf stretch at the wall",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 4,
    equipment: ["Wall or sturdy surface"],
    summary: "A simple stretch after walking, especially for tight calves.",
    steps: [
      "Place both hands on a wall and step your right foot back.",
      "Keep the back heel down and lean forward until you feel a mild stretch, holding 20 seconds.",
      "Swap legs and repeat twice each side.",
    ],
    safety:
      "Hold a wall for balance. Never bounce; keep the stretch steady.",
  },
  {
    key: "stretch-hamstring-chair",
    name: "Seated hamstring stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 6,
    equipment: ["Chair"],
    summary: "Stretches the back of the thighs while fully supported.",
    steps: [
      "Sit on the edge of a chair and straighten one leg with the heel on the floor.",
      "Keeping your back straight, lean forward slightly until you feel a mild stretch, holding 20 seconds.",
      "Swap legs and repeat twice each side.",
    ],
    safety:
      "Lean from the hips, not by rounding your back. Keep the stretch mild.",
  },
  {
    key: "stretch-hip-flexor",
    name: "Standing hip stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 5,
    equipment: ["Wall or chair"],
    summary: "Eases tightness at the front of the hip from sitting.",
    steps: [
      "Hold a wall or chair for support and step your right foot back.",
      "Tuck your pelvis slightly and press the back hip forward until you feel a mild stretch, holding 20 seconds.",
      "Swap sides and repeat twice each way.",
    ],
    safety:
      "Keep your back upright. Stop if you feel lower-back pain.",
  },
  {
    key: "stretch-wrists-hands",
    name: "Wrist and hand stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 4,
    equipment: [],
    summary: "Useful after cooking, cleaning or long phone use.",
    steps: [
      "Extend one arm with the palm up and gently pull the fingers back for 15 seconds.",
      "Turn the palm down and gently pull the hand toward you for 15 seconds.",
      "Repeat on the other hand, twice each.",
    ],
    safety: "Keep the pull light. Stop if you feel numbness or tingling.",
  },
  {
    key: "stretch-wake-up",
    name: "Morning wake-up stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 6,
    equipment: [],
    summary: "A short full-body sequence to start the day without stiffness.",
    steps: [
      "Reach both arms overhead and take three slow breaths.",
      "Roll your shoulders and gently twist your torso left, then right.",
      "Finish with a slow forward bend and stand up one vertebra at a time.",
    ],
    safety:
      "Do this gently in the first minutes after waking. Sit down if you feel dizzy.",
  },
  {
    key: "stretch-evening-wind-down",
    name: "Evening wind-down stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 8,
    equipment: ["Mat or carpet"],
    summary: "Slow stretches to help you relax before bed.",
    steps: [
      "Lie on your back and hug your knees for 30 seconds.",
      "Gently twist both knees to one side for 20 seconds, then the other.",
      "Finish with 5 slow, deep breaths.",
    ],
    safety: "Move slowly and keep breathing. Skip any position that feels painful.",
  },
  {
    key: "stretch-desk-break",
    name: "Desk-break stretch",
    category: "STRETCHING",
    difficulty: "GENTLE",
    minutes: 4,
    equipment: [],
    summary: "A two-minute reset you can repeat a few times while working.",
    steps: [
      "Stand and roll your shoulders back 10 times.",
      "Reach overhead and take three slow breaths.",
      "Do a gentle standing side stretch for 10 seconds on each side.",
    ],
    safety: "Keep movements small if you are in a tight space or wearing a headset.",
  },

  // ------------------------------------------------------------- LOW IMPACT
  {
    key: "low-water-walking",
    name: "Water walking in the pool",
    category: "LOW_IMPACT",
    difficulty: "EASY",
    minutes: 20,
    equipment: ["Swimming pool", "Swimwear"],
    summary: "Walking in chest-deep water lowers the load on joints.",
    steps: [
      "Enter the shallow end and walk slowly for 5 minutes.",
      "Walk across the pool for 12 minutes at a steady pace, using your arms.",
      "Finish with 3 minutes of easy walking and hold the edge to stretch your legs.",
    ],
    safety:
      "Only enter the water with someone nearby. Use handrails, and leave the pool if you feel cold or unwell.",
  },
  {
    key: "low-stationary-cycle",
    name: "Easy stationary cycling",
    category: "LOW_IMPACT",
    difficulty: "EASY",
    minutes: 15,
    equipment: ["Stationary bike"],
    summary: "Steady pedalling at low resistance, seated the whole time.",
    steps: [
      "Set the seat so your knee is slightly bent at the bottom of the pedal stroke.",
      "Pedal slowly for 3 minutes, then steadily for 10 minutes at low resistance.",
      "Slow down for 2 minutes and stretch your thighs.",
    ],
    safety:
      "Keep the resistance low. Stop if you feel knee pain or breathlessness.",
  },
  {
    key: "low-chair-march",
    name: "Seated marching",
    category: "LOW_IMPACT",
    difficulty: "GENTLE",
    minutes: 8,
    equipment: ["Chair with a back"],
    summary: "Gentle seated movement for days when standing is harder.",
    steps: [
      "Sit tall and march your knees up alternately for 1 minute.",
      "Rest 30 seconds, then repeat 4 times.",
      "Finish with 10 slow shoulder rolls.",
    ],
    safety:
      "Use a stable chair on a non-slip floor. Keep your back supported.",
  },
  {
    key: "low-step-touch",
    name: "Step touch",
    category: "LOW_IMPACT",
    difficulty: "EASY",
    minutes: 8,
    equipment: [],
    summary: "Simple side-to-side stepping with arm movement.",
    steps: [
      "Step to the right and bring the left foot to meet it, swinging your arms.",
      "Step back to the left and repeat for 1 minute.",
      "Rest 30 seconds and repeat 4 times.",
    ],
    safety:
      "Clear the floor around you and hold a chair if balance is a concern.",
  },
  {
    key: "low-chair-squat",
    name: "Sit-to-stand",
    category: "LOW_IMPACT",
    difficulty: "EASY",
    minutes: 6,
    equipment: ["Sturdy chair"],
    summary: "Practises the movement you use all day, at a safe height.",
    steps: [
      "Sit on the front half of a chair with feet flat and slightly apart.",
      "Lean forward slightly and stand up, pressing through your feet.",
      "Sit back down slowly and repeat 8–10 times, resting as needed.",
    ],
    safety:
      "Use a chair that will not slide. Keep a counter or wall nearby if you feel unsteady.",
  },
  {
    key: "low-wall-push",
    name: "Wall push",
    category: "LOW_IMPACT",
    difficulty: "EASY",
    minutes: 6,
    equipment: ["Wall"],
    summary: "A gentle upper-body strength option with no equipment.",
    steps: [
      "Place both hands on a wall at shoulder height and step back a little.",
      "Bend your elbows to bring your chest toward the wall, then push back.",
      "Do 8 slow repetitions, rest, then repeat twice.",
    ],
    safety:
      "Keep your body in one line and your feet planted. Skip if your shoulders hurt.",
  },
  {
    key: "low-band-row",
    name: "Seated band row",
    category: "LOW_IMPACT",
    difficulty: "MODERATE",
    minutes: 8,
    equipment: ["Resistance band"],
    summary: "Pulls the shoulders back to counter a rounded posture.",
    steps: [
      "Sit tall and loop the band around both feet, holding an end in each hand.",
      "Pull the band back by bending your elbows, squeezing your shoulder blades.",
      "Do 10 slow repetitions and rest; repeat twice.",
    ],
    safety:
      "Check the band for tears before use. Keep the movement slow and controlled.",
  },
  {
    key: "low-toe-taps",
    name: "Seated toe taps and heel raises",
    category: "LOW_IMPACT",
    difficulty: "GENTLE",
    minutes: 5,
    equipment: ["Chair"],
    summary: "Keeps the ankles and lower legs moving while seated.",
    steps: [
      "Sit with feet flat and lift your toes, then your heels, 15 times each.",
      "Draw circles with each ankle 10 times in each direction.",
      "Finish with 10 gentle calf pumps.",
    ],
    safety: "Move within a comfortable range. Stop if your ankles swell or hurt.",
  },
  {
    key: "low-gentle-aerobics",
    name: "Gentle low-impact aerobics",
    category: "LOW_IMPACT",
    difficulty: "MODERATE",
    minutes: 15,
    equipment: [],
    summary: "Marching, side steps and arm swings in short intervals.",
    steps: [
      "March in place for 3 minutes to warm up.",
      "Alternate 1 minute of side steps with 1 minute of marching for 10 minutes.",
      "Cool down with 2 minutes of slow marching and shoulder rolls.",
    ],
    safety:
      "Keep both feet low to the floor and hold a chair for balance if needed.",
  },

  // --------------------------------------------------------------- MOBILITY
  {
    key: "mob-cat-cow",
    name: "Cat–cow spine mobility",
    category: "MOBILITY",
    difficulty: "GENTLE",
    minutes: 5,
    equipment: ["Mat or carpet"],
    summary: "A slow rocking movement to free up the spine.",
    steps: [
      "Start on hands and knees with a flat back.",
      "Round your back gently and tuck your chin, then lift your chest and tailbone.",
      "Move slowly between the two 8–10 times, breathing with the movement.",
    ],
    safety:
      "Use a cushion under your knees. Come onto your hands only if your wrists are comfortable.",
  },
  {
    key: "mob-shoulder-circles",
    name: "Shoulder circles",
    category: "MOBILITY",
    difficulty: "GENTLE",
    minutes: 3,
    equipment: [],
    summary: "Warms the shoulders before or after any upper-body activity.",
    steps: [
      "Stand or sit tall with arms relaxed at your sides.",
      "Circle both shoulders forward 10 times, then backward 10 times.",
      "Finish with 5 large arm circles each way.",
    ],
    safety: "Keep circles small at first and increase only if comfortable.",
  },
  {
    key: "mob-ankle-mobility",
    name: "Ankle mobility",
    category: "MOBILITY",
    difficulty: "GENTLE",
    minutes: 4,
    equipment: ["Chair"],
    summary: "Helps walking feel easier, especially after sitting.",
    steps: [
      "Sit and lift one foot slightly off the floor.",
      "Write the alphabet in the air with your foot, then swap feet.",
      "Finish with 10 gentle ankle pumps on each side.",
    ],
    safety: "Keep the movement small if you have ankle swelling or injury.",
  },
  {
    key: "mob-hip-circles",
    name: "Standing hip circles",
    category: "MOBILITY",
    difficulty: "EASY",
    minutes: 4,
    equipment: ["Chair or wall"],
    summary: "Loosens the hips with a supported, controlled circle.",
    steps: [
      "Hold a chair back and lift one knee slightly.",
      "Draw small circles with the knee 8 times each way.",
      "Swap legs and repeat.",
    ],
    safety: "Hold on firmly. Keep the circles small and skip if you feel hip pain.",
  },
  {
    key: "mob-thoracic-rotation",
    name: "Seated upper-body rotation",
    category: "MOBILITY",
    difficulty: "GENTLE",
    minutes: 4,
    equipment: ["Chair"],
    summary: "A gentle twist that helps the upper back move freely.",
    steps: [
      "Sit tall with feet flat and arms crossed over your chest.",
      "Turn slowly to the right as far as comfortable, then back to centre.",
      "Repeat 6 times each side.",
    ],
    safety:
      "Twist only from the upper body. Stop if you feel back pain or dizziness.",
  },
  {
    key: "mob-balance-stand",
    name: "Supported single-leg stand",
    category: "MOBILITY",
    difficulty: "EASY",
    minutes: 4,
    equipment: ["Counter or chair"],
    summary: "Practises balance while holding on for safety.",
    steps: [
      "Stand facing a counter and hold it with both hands.",
      "Shift your weight onto one leg and lift the other foot slightly for 10 seconds.",
      "Swap legs and repeat 3 times each.",
    ],
    safety:
      "Always keep both hands on a secure surface. Stop if you feel unsteady.",
  },
  {
    key: "mob-neck-mobility",
    name: "Gentle neck mobility",
    category: "MOBILITY",
    difficulty: "GENTLE",
    minutes: 4,
    equipment: [],
    summary: "Slow, small movements to ease a stiff neck.",
    steps: [
      "Sit tall and turn your head slowly to the right, then left, 6 times each.",
      "Tilt your head toward each shoulder and hold 10 seconds.",
      "Finish with 5 slow shoulder rolls.",
    ],
    safety:
      "Never force your neck backward and never roll it in full circles. Stop if you feel dizzy.",
  },
  {
    key: "mob-spine-roll-down",
    name: "Standing spine roll-down",
    category: "MOBILITY",
    difficulty: "EASY",
    minutes: 4,
    equipment: [],
    summary: "A slow, supported forward bend to release the back.",
    steps: [
      "Stand with knees soft and let your chin drop toward your chest.",
      "Roll down slowly, letting your arms hang, then pause for 3 breaths.",
      "Roll up one vertebra at a time and finish with a shoulder roll.",
    ],
    safety:
      "Keep your knees soft and rise slowly to avoid dizziness. Skip if you have uncontrolled blood pressure.",
  },

  // ------------------------------------------------------------------- HOME
  {
    key: "home-light-housework",
    name: "Light housework",
    category: "HOME",
    difficulty: "GENTLE",
    minutes: 15,
    equipment: [],
    summary: "Everyday tidying counts as movement when done at a steady pace.",
    steps: [
      "Pick one small area of the house to tidy.",
      "Work at a steady pace for 12 minutes, taking breaks as needed.",
      "Finish with a slow walk around the room and a shoulder roll.",
    ],
    safety:
      "Avoid lifting heavy items. Bend your knees, not your back, for anything lower than hip height.",
  },
  {
    key: "home-garden-potter",
    name: "Garden pottering",
    category: "HOME",
    difficulty: "EASY",
    minutes: 20,
    equipment: ["Gloves", "Small watering can"],
    summary: "Watering, potting and gentle weeding at your own pace.",
    steps: [
      "Start with 5 minutes of standing work such as watering.",
      "Continue with light potting or weeding for 10 minutes, kneeling on a cushion.",
      "Stand up slowly, then walk around for 3 minutes.",
    ],
    safety:
      "Kneel on a soft surface, use long-handled tools where possible, and keep out of the midday sun.",
  },
  {
    key: "home-cooking-standing",
    name: "Cooking a meal",
    category: "HOME",
    difficulty: "GENTLE",
    minutes: 20,
    equipment: [],
    summary: "Standing, chopping and moving around the kitchen at a gentle pace.",
    steps: [
      "Prepare ingredients standing at the counter.",
      "Stir and move around the kitchen as you cook.",
      "Sit down for a break halfway if standing becomes tiring.",
    ],
    safety:
      "Use a mat on hard floors and keep items within easy reach. Avoid lifting heavy pans.",
  },
  {
    key: "home-laundry",
    name: "Laundry routine",
    category: "HOME",
    difficulty: "GENTLE",
    minutes: 12,
    equipment: [],
    summary: "Sorting, hanging and folding as a gentle movement session.",
    steps: [
      "Sort and load laundry standing for a few minutes.",
      "Hang or fold clothes at a comfortable height.",
      "Take a short break between each part.",
    ],
    safety:
      "Never carry a full basket up stairs. Use a trolley or carry smaller loads.",
  },
  {
    key: "home-sweeping",
    name: "Sweeping the floor",
    category: "HOME",
    difficulty: "EASY",
    minutes: 10,
    equipment: ["Soft broom"],
    summary: "A simple whole-room routine that involves walking and reaching.",
    steps: [
      "Sweep one room in slow, steady strokes.",
      "Change sides so both arms do some work.",
      "Rest for a minute, then sweep a second room if you feel comfortable.",
    ],
    safety:
      "Stop if your back or shoulders start to ache, and avoid twisting sharply.",
  },
  {
    key: "home-vacuuming",
    name: "Light vacuuming",
    category: "HOME",
    difficulty: "MODERATE",
    minutes: 12,
    equipment: ["Vacuum cleaner"],
    summary: "A slightly more demanding household task, done in short sections.",
    steps: [
      "Vacuum one room for 5 minutes using slow, steady pushes.",
      "Rest for a minute and drink some water.",
      "Continue in another room for 5 more minutes.",
    ],
    safety:
      "Keep the cord away from your feet, avoid heavy lifting, and stop if you become breathless.",
  },
  {
    key: "home-play-with-child",
    name: "Active play with a child",
    category: "HOME",
    difficulty: "EASY",
    minutes: 15,
    equipment: [],
    summary: "Floor play, gentle chasing and moving together indoors.",
    steps: [
      "Sit on the floor and play for 5 minutes, getting up and down carefully.",
      "Move around the room with the child at a gentle pace for 5 minutes.",
      "Finish with 5 minutes of calm play or a slow walk.",
    ],
    safety:
      "Keep play gentle and avoid sudden twisting or lifting. Use a chair to help you get up from the floor.",
  },
  {
    key: "home-dance-music",
    name: "Dancing to three songs",
    category: "HOME",
    difficulty: "EASY",
    minutes: 12,
    equipment: ["Music"],
    summary: "A fun, low-pressure way to move at home.",
    steps: [
      "Choose three songs you enjoy.",
      "Move gently to the first two, then sit down and sway to the third.",
      "Finish with a slow stretch for your calves and shoulders.",
    ],
    safety:
      "Clear the floor and keep a chair nearby. Skip jumping movements.",
  },
  {
    key: "home-tidy-routine",
    name: "Ten-minute tidy",
    category: "HOME",
    difficulty: "GENTLE",
    minutes: 10,
    equipment: [],
    summary: "A short, timed routine that gets you moving without a big task.",
    steps: [
      "Set a timer for 10 minutes.",
      "Move around one room putting things away.",
      "Stop when the timer ends, even if the room is not perfect.",
    ],
    safety:
      "Avoid lifting heavy boxes. Ask for help with anything above shoulder height.",
  },
];

const BY_KEY = new Map(ACTIVITIES.map((activity) => [activity.key, activity]));

export function getActivity(key: string): Activity | null {
  return BY_KEY.get(key) ?? null;
}

export interface ActivityFilter {
  query?: string;
  category?: ActivityCategoryKey | null;
  difficulty?: ActivityDifficultyKey | null;
}

export function matchesFilter(
  activity: Activity,
  filter: ActivityFilter,
): boolean {
  if (filter.category && activity.category !== filter.category) {
    return false;
  }
  if (filter.difficulty && activity.difficulty !== filter.difficulty) {
    return false;
  }
  const query = filter.query?.trim().toLowerCase();
  if (!query) {
    return true;
  }
  const haystack = [
    activity.key,
    activity.name,
    activity.summary,
    CATEGORY_LABELS[activity.category],
    DIFFICULTY_LABELS[activity.difficulty],
    ...activity.equipment,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

/** Browse the library. Deterministic order: category, then name. */
export function browseActivities(filter: ActivityFilter = {}): Activity[] {
  return ACTIVITIES.filter((activity) => matchesFilter(activity, filter)).sort(
    (a, b) =>
      ACTIVITY_CATEGORIES.indexOf(a.category) -
        ACTIVITY_CATEGORIES.indexOf(b.category) ||
      a.name.localeCompare(b.name),
  );
}

/** Minimum total minutes for a "moderate" day, used only in copy, not scoring. */
export function totalMinutes(activities: Activity[]): number {
  return activities.reduce((sum, activity) => sum + activity.minutes, 0);
}
