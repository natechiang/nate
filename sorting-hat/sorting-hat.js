(function () {
  'use strict';

  // ─────────────────────────────────────────────
  //  Sorting Hat — Personality Evaluation Engine
  // ─────────────────────────────────────────────

  // ─── Constants ───────────────────────────────

  const CONFIDENCE_THRESHOLD = 1.5;

  /**
   * House data: name, crest emoji, canonical description, and defining traits.
   * Descriptions reference canonical house values per Req 7.4.
   */
  const HOUSE_DATA = {
    gryffindor: {
      name: 'Gryffindor',
      crest: '🦁',
      description:
        'You belong in Gryffindor, where dwell the brave at heart. ' +
        'Gryffindors are defined by their courage, chivalry, and nerve — ' +
        'they stand up for what is right even when it is difficult, ' +
        'and their daring sets them apart from all others at Hogwarts.',
      traits: ['Brave', 'Daring', 'Chivalrous', 'Nerve', 'Passionate'],
    },
    hufflepuff: {
      name: 'Hufflepuff',
      crest: '🦡',
      description:
        'You belong in Hufflepuff, where they are just and loyal. ' +
        'Hufflepuffs are celebrated for their patience, hard work, and fairness — ' +
        'they value every person equally, toil without complaint, ' +
        'and build the kind of steadfast loyalty that lasts a lifetime.',
      traits: ['Loyal', 'Patient', 'Fair', 'Hard-working', 'Kind'],
    },
    ravenclaw: {
      name: 'Ravenclaw',
      crest: '🦅',
      description:
        'You belong in Ravenclaw, if you have a ready mind. ' +
        'Ravenclaws prize wit, wisdom, and a thirst for learning above all else — ' +
        'they seek to understand the world through curiosity and creativity, ' +
        'and those of wit and learning will always find their kind here.',
      traits: ['Wise', 'Witty', 'Curious', 'Creative', 'Learned'],
    },
    slytherin: {
      name: 'Slytherin',
      crest: '🐍',
      description:
        'You belong in Slytherin, where you will make your real friends. ' +
        'Slytherins are driven by ambition, resourcefulness, and cunning — ' +
        'they pursue their goals with determination and shrewd intelligence, ' +
        'and those cunning folk use any means to achieve their ends.',
      traits: ['Ambitious', 'Cunning', 'Resourceful', 'Determined', 'Shrewd'],
    },
  };

  /**
   * Dimension weights per house, including negative weights (Req 4.2 and 4.3).
   * House score = Σ_d (dimensionScores[d] × (DIMENSION_WEIGHTS[house][d] ?? 0))
   */
  const DIMENSION_WEIGHTS = {
    gryffindor: {
      Courage:  1.0,
      Loyalty:  0.6,
      Ambition: 0.4,
      Empathy:  0.5,
    },
    hufflepuff: {
      Loyalty:    1.0,
      Fairness:   0.8,
      Empathy:    0.8,
      Creativity: 0.4,
      Cunning:   -0.3,
    },
    ravenclaw: {
      Intellect:  1.0,
      Creativity: 0.8,
      Fairness:   0.5,
      Cunning:    0.4,
      Empathy:   -0.2,
    },
    slytherin: {
      Ambition:  1.0,
      Cunning:   0.9,
      Intellect: 0.5,
      Courage:   0.3,
      Empathy:  -0.4,
      Fairness: -0.3,
    },
  };

  /**
   * The tiebreaker question, asked when the top house score is less than 1.5×
   * the second-highest score (Req 4.8). Fixed — not drawn from the Question_Bank.
   */
  const TIEBREAKER_QUESTION = {
    id: 'tiebreaker',
    type: 'scenario',
    text: 'Your greatest achievement — was it something you did for yourself, or something you did for someone else?',
    choices: [
      {
        label: 'A',
        text: 'For myself',
        scoreVector: { Ambition: 3, Cunning: 1 },
      },
      {
        label: 'B',
        text: 'For someone else',
        scoreVector: { Loyalty: 3, Empathy: 2 },
      },
      {
        label: 'C',
        text: 'Both equally',
        scoreVector: { Fairness: 2, Courage: 1 },
      },
      {
        label: 'D',
        text: "I'm still working towards it",
        scoreVector: { Intellect: 2, Ambition: 1 },
      },
    ],
  };

  /**
   * The full pool of questions available for selection each session (Req 4.5, 8.3).
   * Each question has an id, type ('scenario' | 'fast-pick'), text, and exactly 4 choices.
   * Each choice has a label (A–D), display text, and a scoreVector of dimension deltas.
   */
  const QUESTION_BANK = [
    // ── Q1 ──────────────────────────────────────────────────────────────────
    {
      id: 1,
      type: 'scenario',
      text: 'Your boss takes credit for your idea in a big meeting. What do you do?',
      choices: [
        {
          label: 'A',
          text: 'Speak up immediately and correct the record',
          scoreVector: { Courage: 2, Fairness: 1 },
        },
        {
          label: 'B',
          text: 'Talk to them privately afterwards',
          scoreVector: { Loyalty: 1, Cunning: 1, Fairness: 1 },
        },
        {
          label: 'C',
          text: 'Let it go — the work speaks for itself',
          scoreVector: { Empathy: 1, Loyalty: 1 },
        },
        {
          label: 'D',
          text: 'Use it as leverage later',
          scoreVector: { Ambition: 2, Cunning: 2, Fairness: -1 },
        },
      ],
    },
    // ── Q2 ──────────────────────────────────────────────────────────────────
    {
      id: 2,
      type: 'scenario',
      text: "A friend texts asking for help moving on your only free weekend. You're exhausted.",
      choices: [
        {
          label: 'A',
          text: 'Drop everything — they need me',
          scoreVector: { Loyalty: 2, Empathy: 2 },
        },
        {
          label: 'B',
          text: 'Help for a few hours but set a limit',
          scoreVector: { Fairness: 2, Empathy: 1 },
        },
        {
          label: 'C',
          text: 'Suggest hiring movers, offer to pay half',
          scoreVector: { Creativity: 1, Cunning: 1, Empathy: 1 },
        },
        {
          label: 'D',
          text: 'Be honest — I need this weekend for myself',
          scoreVector: { Courage: 1, Ambition: 1 },
        },
      ],
    },
    // ── Q3 ──────────────────────────────────────────────────────────────────
    {
      id: 3,
      type: 'scenario',
      text: "You're halfway through a project you've lost interest in. Quitting means letting people down.",
      choices: [
        {
          label: 'A',
          text: 'Push through — I committed to it',
          scoreVector: { Loyalty: 2, Courage: 1 },
        },
        {
          label: 'B',
          text: 'Finish it but renegotiate the scope',
          scoreVector: { Cunning: 1, Fairness: 1, Ambition: 1 },
        },
        {
          label: 'C',
          text: 'Have an honest conversation and step back',
          scoreVector: { Courage: 2, Fairness: 1 },
        },
        {
          label: 'D',
          text: 'Quietly do the minimum to get it done',
          scoreVector: { Cunning: 1, Ambition: 1 },
        },
      ],
    },
    // ── Q4 ──────────────────────────────────────────────────────────────────
    {
      id: 4,
      type: 'scenario',
      text: "You find a loophole that gives you a big advantage. It's allowed, but feels off.",
      choices: [
        {
          label: 'A',
          text: 'Use it — rules are rules',
          scoreVector: { Cunning: 2, Ambition: 2 },
        },
        {
          label: 'B',
          text: 'Use it but tell others about it too',
          scoreVector: { Fairness: 2, Cunning: 1 },
        },
        {
          label: 'C',
          text: 'Ignore it — I want to win on merit',
          scoreVector: { Courage: 1, Fairness: 2 },
        },
        {
          label: 'D',
          text: 'Report it so it gets closed',
          scoreVector: { Fairness: 3, Loyalty: 1, Cunning: -1 },
        },
      ],
    },
    // ── Q5 ──────────────────────────────────────────────────────────────────
    {
      id: 5,
      type: 'scenario',
      text: "Free Saturday, zero obligations. What's your ideal day?",
      choices: [
        {
          label: 'A',
          text: "Deep dive into something I've been curious about",
          scoreVector: { Intellect: 3, Creativity: 1 },
        },
        {
          label: 'B',
          text: 'Spend it with the people I care about',
          scoreVector: { Loyalty: 2, Empathy: 2 },
        },
        {
          label: 'C',
          text: 'Work on a personal project or creative thing',
          scoreVector: { Creativity: 3, Ambition: 1 },
        },
        {
          label: 'D',
          text: 'Plan something that sets me up for next week',
          scoreVector: { Ambition: 2, Cunning: 1 },
        },
      ],
    },
    // ── Q6 ──────────────────────────────────────────────────────────────────
    {
      id: 6,
      type: 'scenario',
      text: "Someone you don't like is being left out of a group. Do you say something?",
      choices: [
        {
          label: 'A',
          text: "Yes, immediately — it's just wrong",
          scoreVector: { Courage: 2, Fairness: 2 },
        },
        {
          label: 'B',
          text: 'Yes, but privately to the group organiser',
          scoreVector: { Fairness: 1, Cunning: 1, Empathy: 1 },
        },
        {
          label: 'C',
          text: "I'd include them myself without making it a thing",
          scoreVector: { Empathy: 3, Loyalty: 1 },
        },
        {
          label: 'D',
          text: "Not my problem — I don't even like them",
          scoreVector: { Ambition: 1, Cunning: 1, Empathy: -1 },
        },
      ],
    },
    // ── Q7 ──────────────────────────────────────────────────────────────────
    {
      id: 7,
      type: 'scenario',
      text: 'Six months of work, no recognition. Do you keep going?',
      choices: [
        {
          label: 'A',
          text: 'Yes — the work itself is the reward',
          scoreVector: { Loyalty: 2, Intellect: 1 },
        },
        {
          label: 'B',
          text: "Yes, but I'd make sure people noticed",
          scoreVector: { Ambition: 2, Cunning: 1 },
        },
        {
          label: 'C',
          text: "I'd reassess whether it's worth my time",
          scoreVector: { Ambition: 1, Cunning: 1 },
        },
        {
          label: 'D',
          text: "I'd finish it — I don't quit things",
          scoreVector: { Courage: 2, Loyalty: 1 },
        },
      ],
    },
    // ── Q8 ──────────────────────────────────────────────────────────────────
    {
      id: 8,
      type: 'scenario',
      text: 'You just solved a hard problem. What matters more to you?',
      choices: [
        {
          label: 'A',
          text: 'What I can do with the answer',
          scoreVector: { Ambition: 2, Cunning: 1 },
        },
        {
          label: 'B',
          text: 'That I figured it out',
          scoreVector: { Intellect: 3, Creativity: 1 },
        },
        {
          label: 'C',
          text: 'Sharing it so others can benefit',
          scoreVector: { Empathy: 2, Fairness: 1 },
        },
        {
          label: 'D',
          text: "That it proves what I'm capable of",
          scoreVector: { Ambition: 2, Courage: 1 },
        },
      ],
    },
    // ── Q9 ──────────────────────────────────────────────────────────────────
    {
      id: 9,
      type: 'fast-pick',
      text: 'Feared or loved? First instinct.',
      choices: [
        {
          label: 'A',
          text: 'Loved',
          scoreVector: { Empathy: 2, Loyalty: 2 },
        },
        {
          label: 'B',
          text: 'Feared',
          scoreVector: { Ambition: 2, Cunning: 2 },
        },
        {
          label: 'C',
          text: 'Respected',
          scoreVector: { Courage: 2, Fairness: 1 },
        },
        {
          label: 'D',
          text: "Neither — I don't need either",
          scoreVector: { Intellect: 2, Creativity: 1 },
        },
      ],
    },
    // ── Q10 ─────────────────────────────────────────────────────────────────
    {
      id: 10,
      type: 'fast-pick',
      text: 'One seat left on the train. An elderly person is also rushing for it. You got there first.',
      choices: [
        {
          label: 'A',
          text: 'Give it up without hesitation',
          scoreVector: { Empathy: 3, Fairness: 1 },
        },
        {
          label: 'B',
          text: 'Give it up but feel a little annoyed',
          scoreVector: { Fairness: 2, Empathy: 1 },
        },
        {
          label: 'C',
          text: 'Take it — I got here first',
          scoreVector: { Ambition: 1, Cunning: 1 },
        },
        {
          label: 'D',
          text: 'Offer to share the journey standing',
          scoreVector: { Creativity: 1, Empathy: 2 },
        },
      ],
    },
    // ── Q11 ─────────────────────────────────────────────────────────────────
    {
      id: 11,
      type: 'fast-pick',
      text: 'Insider information. Guaranteed win. No one ever knows. Yes or no?',
      choices: [
        {
          label: 'A',
          text: 'Yes',
          scoreVector: { Cunning: 3, Ambition: 2, Fairness: -2 },
        },
        {
          label: 'B',
          text: 'No',
          scoreVector: { Fairness: 3, Courage: 1 },
        },
        {
          label: 'C',
          text: "Depends what's at stake",
          scoreVector: { Cunning: 2, Ambition: 1 },
        },
        {
          label: 'D',
          text: "No — and I'd feel uncomfortable even knowing it",
          scoreVector: { Fairness: 2, Empathy: 1, Loyalty: 1 },
        },
      ],
    },
    // ── Q12 ─────────────────────────────────────────────────────────────────
    {
      id: 12,
      type: 'fast-pick',
      text: 'Tonight: fascinating book alone, or out with people you love?',
      choices: [
        {
          label: 'A',
          text: 'Book',
          scoreVector: { Intellect: 3, Creativity: 1 },
        },
        {
          label: 'B',
          text: 'People',
          scoreVector: { Loyalty: 2, Empathy: 2 },
        },
        {
          label: 'C',
          text: "Both — I'd bring the book and read to them",
          scoreVector: { Creativity: 2, Empathy: 1 },
        },
        {
          label: 'D',
          text: "Neither — I'd be doing something productive",
          scoreVector: { Ambition: 2, Cunning: 1 },
        },
      ],
    },
    // ── Q13 ─────────────────────────────────────────────────────────────────
    {
      id: 13,
      type: 'scenario',
      text: "You discover a colleague has been quietly taking shortcuts that no one else has noticed. The project is on track. Do you say anything?",
      choices: [
        {
          label: 'A',
          text: 'Yes — standards matter even when no one is watching',
          scoreVector: { Courage: 2, Fairness: 2 },
        },
        {
          label: 'B',
          text: 'Mention it privately to them first',
          scoreVector: { Loyalty: 1, Fairness: 1, Empathy: 1 },
        },
        {
          label: 'C',
          text: "No — the project is fine, why rock the boat?",
          scoreVector: { Cunning: 1, Ambition: 1 },
        },
        {
          label: 'D',
          text: 'Study their method — maybe there is something to learn',
          scoreVector: { Intellect: 2, Creativity: 1 },
        },
      ],
    },
    // ── Q14 ─────────────────────────────────────────────────────────────────
    {
      id: 14,
      type: 'scenario',
      text: "You have a chance to take a prestigious role, but it means leaving a team that depends on you mid-project.",
      choices: [
        {
          label: 'A',
          text: 'Take it — opportunities like this don\'t come twice',
          scoreVector: { Ambition: 3, Cunning: 1 },
        },
        {
          label: 'B',
          text: 'Decline — I won\'t abandon people who count on me',
          scoreVector: { Loyalty: 3, Empathy: 1 },
        },
        {
          label: 'C',
          text: 'Negotiate a delayed start so I can hand things over properly',
          scoreVector: { Fairness: 2, Cunning: 1, Ambition: 1 },
        },
        {
          label: 'D',
          text: 'Ask the team what they think before deciding',
          scoreVector: { Empathy: 2, Loyalty: 1 },
        },
      ],
    },
    // ── Q15 ─────────────────────────────────────────────────────────────────
    {
      id: 15,
      type: 'scenario',
      text: "You are given an open-ended problem with no clear solution. How do you approach it?",
      choices: [
        {
          label: 'A',
          text: 'Research everything written on the subject before forming a view',
          scoreVector: { Intellect: 3, Fairness: 1 },
        },
        {
          label: 'B',
          text: 'Brainstorm wildly first, then filter the best ideas',
          scoreVector: { Creativity: 3, Intellect: 1 },
        },
        {
          label: 'C',
          text: 'Find the fastest path to a workable answer',
          scoreVector: { Ambition: 2, Cunning: 2 },
        },
        {
          label: 'D',
          text: 'Gather a group of smart people and think it through together',
          scoreVector: { Loyalty: 1, Empathy: 1, Intellect: 1 },
        },
      ],
    },
    // ── Q16 ─────────────────────────────────────────────────────────────────
    {
      id: 16,
      type: 'scenario',
      text: "A stranger on the street drops their wallet and doesn't notice. You pick it up.",
      choices: [
        {
          label: 'A',
          text: 'Run after them immediately',
          scoreVector: { Courage: 1, Empathy: 2, Fairness: 1 },
        },
        {
          label: 'B',
          text: 'Hand it in to the nearest authority',
          scoreVector: { Fairness: 3, Loyalty: 1 },
        },
        {
          label: 'C',
          text: 'Check for ID and contact them directly',
          scoreVector: { Intellect: 2, Empathy: 2 },
        },
        {
          label: 'D',
          text: 'Pocket it — finders keepers',
          scoreVector: { Cunning: 3, Fairness: -2, Empathy: -1 },
        },
      ],
    },
    // ── Q17 ─────────────────────────────────────────────────────────────────
    {
      id: 17,
      type: 'scenario',
      text: "You are asked to give a speech in front of a large crowd on a topic you care deeply about.",
      choices: [
        {
          label: 'A',
          text: 'Excited — this is my chance to make an impact',
          scoreVector: { Courage: 2, Ambition: 2 },
        },
        {
          label: 'B',
          text: 'Nervous but I\'ll do it — the message matters more than my comfort',
          scoreVector: { Courage: 3, Empathy: 1 },
        },
        {
          label: 'C',
          text: 'I\'d prepare obsessively until I felt ready',
          scoreVector: { Intellect: 2, Ambition: 1 },
        },
        {
          label: 'D',
          text: 'I\'d find a creative angle that makes the speech memorable',
          scoreVector: { Creativity: 3, Cunning: 1 },
        },
      ],
    },
    // ── Q18 ─────────────────────────────────────────────────────────────────
    {
      id: 18,
      type: 'scenario',
      text: "Two of your closest friends have a falling out and both come to you separately for support.",
      choices: [
        {
          label: 'A',
          text: 'Listen to both without taking sides',
          scoreVector: { Fairness: 2, Empathy: 2 },
        },
        {
          label: 'B',
          text: 'Try to mediate and bring them back together',
          scoreVector: { Loyalty: 2, Empathy: 2, Courage: 1 },
        },
        {
          label: 'C',
          text: 'Support the one I\'m closer to',
          scoreVector: { Loyalty: 3, Cunning: 1 },
        },
        {
          label: 'D',
          text: 'Step back — this is their conflict to resolve',
          scoreVector: { Fairness: 1, Ambition: 1 },
        },
      ],
    },
    // ── Q19 ─────────────────────────────────────────────────────────────────
    {
      id: 19,
      type: 'fast-pick',
      text: 'Rules: meant to be followed, or meant to be understood?',
      choices: [
        {
          label: 'A',
          text: 'Followed',
          scoreVector: { Loyalty: 2, Fairness: 2 },
        },
        {
          label: 'B',
          text: 'Understood',
          scoreVector: { Intellect: 3, Cunning: 1 },
        },
        {
          label: 'C',
          text: 'Followed until they stop making sense',
          scoreVector: { Fairness: 1, Courage: 1, Intellect: 1 },
        },
        {
          label: 'D',
          text: 'Bent when necessary',
          scoreVector: { Cunning: 2, Ambition: 2 },
        },
      ],
    },
    // ── Q20 ─────────────────────────────────────────────────────────────────
    {
      id: 20,
      type: 'fast-pick',
      text: 'You can only keep one: your reputation or your conscience. Which?',
      choices: [
        {
          label: 'A',
          text: 'Reputation',
          scoreVector: { Ambition: 2, Cunning: 2 },
        },
        {
          label: 'B',
          text: 'Conscience',
          scoreVector: { Fairness: 2, Courage: 2 },
        },
        {
          label: 'C',
          text: 'They\'re the same thing to me',
          scoreVector: { Loyalty: 2, Empathy: 1 },
        },
        {
          label: 'D',
          text: 'Depends entirely on the situation',
          scoreVector: { Intellect: 2, Cunning: 1 },
        },
      ],
    },
    // ── Q21 ─────────────────────────────────────────────────────────────────
    {
      id: 21,
      type: 'fast-pick',
      text: 'A blank canvas. First instinct: what do you do with it?',
      choices: [
        {
          label: 'A',
          text: 'Paint something from my imagination',
          scoreVector: { Creativity: 3, Courage: 1 },
        },
        {
          label: 'B',
          text: 'Study great works first, then try to replicate technique',
          scoreVector: { Intellect: 2, Creativity: 1 },
        },
        {
          label: 'C',
          text: 'Ask someone else what they\'d like to see',
          scoreVector: { Empathy: 2, Loyalty: 1 },
        },
        {
          label: 'D',
          text: 'Leave it blank — the potential is the point',
          scoreVector: { Intellect: 2, Creativity: 2 },
        },
      ],
    },
    // ── Q22 ─────────────────────────────────────────────────────────────────
    {
      id: 22,
      type: 'scenario',
      text: "You have the chance to expose a powerful person doing something wrong, but it will cost you professionally.",
      choices: [
        {
          label: 'A',
          text: 'Expose them — the truth matters more than my career',
          scoreVector: { Courage: 3, Fairness: 2 },
        },
        {
          label: 'B',
          text: 'Report it through official channels quietly',
          scoreVector: { Fairness: 2, Cunning: 1, Loyalty: 1 },
        },
        {
          label: 'C',
          text: 'Gather more evidence first before acting',
          scoreVector: { Intellect: 2, Cunning: 1 },
        },
        {
          label: 'D',
          text: 'Stay out of it — it\'s not my fight',
          scoreVector: { Ambition: 1, Cunning: 1 },
        },
      ],
    },
    // ── Q23 ─────────────────────────────────────────────────────────────────
    {
      id: 23,
      type: 'scenario',
      text: "You are building something from scratch with no instructions. How do you start?",
      choices: [
        {
          label: 'A',
          text: 'Sketch out a plan and follow it methodically',
          scoreVector: { Intellect: 2, Ambition: 1 },
        },
        {
          label: 'B',
          text: 'Just start and figure it out as I go',
          scoreVector: { Creativity: 2, Courage: 2 },
        },
        {
          label: 'C',
          text: 'Look for examples of how others have done it',
          scoreVector: { Intellect: 2, Cunning: 1 },
        },
        {
          label: 'D',
          text: 'Involve others so we can build something better together',
          scoreVector: { Loyalty: 2, Empathy: 1, Creativity: 1 },
        },
      ],
    },
    // ── Q24 ─────────────────────────────────────────────────────────────────
    {
      id: 24,
      type: 'scenario',
      text: "You are offered a shortcut that would get you to your goal twice as fast, but it means someone else misses out.",
      choices: [
        {
          label: 'A',
          text: 'Take it — competition is part of the game',
          scoreVector: { Ambition: 3, Cunning: 2, Fairness: -1 },
        },
        {
          label: 'B',
          text: 'Decline — I\'d rather earn it the right way',
          scoreVector: { Fairness: 2, Courage: 1 },
        },
        {
          label: 'C',
          text: 'Take it but find a way to help the other person too',
          scoreVector: { Creativity: 2, Empathy: 2 },
        },
        {
          label: 'D',
          text: 'Ask myself whether I\'d be comfortable if everyone knew',
          scoreVector: { Intellect: 1, Fairness: 2 },
        },
      ],
    },
    // ── Q25 ─────────────────────────────────────────────────────────────────
    {
      id: 25,
      type: 'fast-pick',
      text: 'Head or heart? When they conflict, which wins?',
      choices: [
        {
          label: 'A',
          text: 'Head, always',
          scoreVector: { Intellect: 3, Cunning: 1 },
        },
        {
          label: 'B',
          text: 'Heart, always',
          scoreVector: { Empathy: 2, Loyalty: 2 },
        },
        {
          label: 'C',
          text: 'Head, but I listen to my heart first',
          scoreVector: { Intellect: 2, Empathy: 1 },
        },
        {
          label: 'D',
          text: 'Whichever gives me the better answer in the moment',
          scoreVector: { Creativity: 1, Cunning: 2 },
        },
      ],
    },
    // ── Q26 ─────────────────────────────────────────────────────────────────
    {
      id: 26,
      type: 'fast-pick',
      text: 'You find out a secret that could change everything. Do you share it?',
      choices: [
        {
          label: 'A',
          text: 'Only with the people who need to know',
          scoreVector: { Loyalty: 2, Cunning: 1 },
        },
        {
          label: 'B',
          text: 'Yes — people deserve the truth',
          scoreVector: { Fairness: 2, Courage: 2 },
        },
        {
          label: 'C',
          text: 'No — some secrets are better kept',
          scoreVector: { Cunning: 2, Empathy: 1 },
        },
        {
          label: 'D',
          text: 'I\'d think carefully about the consequences first',
          scoreVector: { Intellect: 3, Fairness: 1 },
        },
      ],
    },
    // ── Q27 ─────────────────────────────────────────────────────────────────
    {
      id: 27,
      type: 'scenario',
      text: "You are the only person who knows the right answer in a room full of confident people saying the wrong thing.",
      choices: [
        {
          label: 'A',
          text: 'Speak up clearly and correct them',
          scoreVector: { Courage: 3, Intellect: 1 },
        },
        {
          label: 'B',
          text: 'Raise my hand and ask a question that leads them to the answer',
          scoreVector: { Intellect: 2, Cunning: 2 },
        },
        {
          label: 'C',
          text: 'Wait for the right moment and then speak',
          scoreVector: { Cunning: 1, Intellect: 1, Ambition: 1 },
        },
        {
          label: 'D',
          text: 'Stay quiet — maybe I\'m the one who\'s wrong',
          scoreVector: { Empathy: 1, Loyalty: 1 },
        },
      ],
    },
    // ── Q28 ─────────────────────────────────────────────────────────────────
    {
      id: 28,
      type: 'scenario',
      text: "You have the power to change one thing about the world. What drives your choice?",
      choices: [
        {
          label: 'A',
          text: 'Whatever reduces the most suffering',
          scoreVector: { Empathy: 3, Fairness: 2 },
        },
        {
          label: 'B',
          text: 'Whatever creates the most opportunity for people to grow',
          scoreVector: { Intellect: 2, Creativity: 2 },
        },
        {
          label: 'C',
          text: 'Whatever makes the system fairer for everyone',
          scoreVector: { Fairness: 3, Loyalty: 1 },
        },
        {
          label: 'D',
          text: 'Whatever gives me the best position to make further changes',
          scoreVector: { Ambition: 2, Cunning: 2 },
        },
      ],
    },
    // ── Q29 ─────────────────────────────────────────────────────────────────
    {
      id: 29,
      type: 'scenario',
      text: "You are given unlimited resources to pursue any project for a year. What do you do?",
      choices: [
        {
          label: 'A',
          text: 'Research a question that has puzzled me for years',
          scoreVector: { Intellect: 3, Creativity: 1 },
        },
        {
          label: 'B',
          text: 'Build something that will outlast me',
          scoreVector: { Ambition: 2, Creativity: 2 },
        },
        {
          label: 'C',
          text: 'Create something beautiful — art, music, or writing',
          scoreVector: { Creativity: 3, Empathy: 1 },
        },
        {
          label: 'D',
          text: 'Dedicate it to helping a community I care about',
          scoreVector: { Loyalty: 2, Empathy: 2, Fairness: 1 },
        },
      ],
    },
    // ── Q30 ─────────────────────────────────────────────────────────────────
    {
      id: 30,
      type: 'fast-pick',
      text: 'Someone challenges you to a debate on a topic you know well. Your first feeling?',
      choices: [
        {
          label: 'A',
          text: 'Bring it on',
          scoreVector: { Courage: 3, Ambition: 1 },
        },
        {
          label: 'B',
          text: 'Curious — I might learn something even if I win',
          scoreVector: { Intellect: 2, Creativity: 1 },
        },
        {
          label: 'C',
          text: 'Cautious — I want to understand their angle first',
          scoreVector: { Cunning: 2, Empathy: 1 },
        },
        {
          label: 'D',
          text: 'Uncomfortable — I prefer collaboration to conflict',
          scoreVector: { Empathy: 2, Loyalty: 1 },
        },
      ],
    },
  ];

  // ─── Runtime State ────────────────────────────

  /**
   * Eight personality dimension scores, all initialised to 0 at session start (Req 4.1).
   */
  let dimensionScores = {
    Courage:    0,
    Loyalty:    0,
    Intellect:  0,
    Ambition:   0,
    Fairness:   0,
    Creativity: 0,
    Cunning:    0,
    Empathy:    0,
  };

  /** Current phase of the application: 'welcome' | 'ceremony' | 'tiebreaker' | 'result' */
  let appState = 'welcome';

  /** The 12 questions selected for the current session. */
  let sessionQuestions = [];

  /** Index of the current question being asked (0–11, or 12 for tiebreaker). */
  let currentQuestionIdx = 0;

  /** Lock flag — true while the hat is "thinking" (typing indicator visible). */
  let isThinking = false;

  // ─── Persistence ─────────────────────────────

  const SAVED_RESULT_KEY = 'sh_saved_result';

  /**
   * Loads the saved sorting result from localStorage.
   * Returns `{ house, date }` on success, or `null` if absent, malformed, or
   * localStorage is unavailable (e.g. private browsing / quota exceeded).
   * Req 1.1, 1.2, 8.1
   */
  function loadSavedResult() {
    try {
      const raw = localStorage.getItem(SAVED_RESULT_KEY);
      if (raw === null) return null;
      const parsed = JSON.parse(raw);
      return parsed;
    } catch (err) {
      console.warn('[SortingHat] Could not load saved result from localStorage:', err);
      return null;
    }
  }

  /**
   * Persists the sorting result to localStorage.
   * Writes `{ house, date: <ISO 8601 timestamp> }` under key `sh_saved_result`.
   * Silently no-ops if localStorage is unavailable.
   * Req 8.1, 6.6
   * @param {string} house - The assigned house name (e.g. 'Gryffindor').
   */
  function saveResult(house) {
    try {
      const record = { house, date: new Date().toISOString() };
      localStorage.setItem(SAVED_RESULT_KEY, JSON.stringify(record));
    } catch (err) {
      console.warn('[SortingHat] Could not save result to localStorage:', err);
    }
  }

  /**
   * Removes the saved sorting result from localStorage.
   * Silently no-ops if localStorage is unavailable.
   * Req 6.3
   */
  function clearResult() {
    try {
      localStorage.removeItem(SAVED_RESULT_KEY);
    } catch (err) {
      console.warn('[SortingHat] Could not clear result from localStorage:', err);
    }
  }

  /**
   * Loads the indices of questions used in the last session from localStorage.
   * Returns `[]` if the key is absent, the value is malformed JSON, or
   * localStorage is unavailable.
   * Req 8.6
   * @returns {number[]}
   */
  function loadLastIndices() {
    try {
      const raw = localStorage.getItem('sh_last_indices');
      if (raw === null) return [];
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[SortingHat] Could not load last indices from localStorage:', err);
      return [];
    }
  }

  /**
   * Persists the indices of the questions used in the current session.
   * Serialises the array to key `sh_last_indices` in localStorage.
   * Silently no-ops if localStorage is unavailable.
   * Req 8.6
   * @param {number[]} arr - Array of question indices from the current session.
   */
  function saveLastIndices(arr) {
    try {
      localStorage.setItem('sh_last_indices', JSON.stringify(arr));
    } catch (err) {
      console.warn('[SortingHat] Could not save last indices to localStorage:', err);
    }
  }

  // ─── Scoring Engine ───────────────────────────

  /**
   * Applies a score vector to the running dimension scores (Req 4.4).
   * Iterates over each [dimension, delta] entry and adds the delta to the
   * corresponding dimensionScores entry. Handles both positive and negative deltas.
   *
   * @param {Record<string, number>} scoreVector - Map of dimension name to numeric delta.
   */
  function applyScoreVector(scoreVector) {
    for (const [dimension, delta] of Object.entries(scoreVector)) {
      dimensionScores[dimension] += delta;
    }
  }

  /**
   * Computes the weighted house score for each of the four houses.
   *
   * Formula: houseScore(h) = Σ_d (dimensionScores[d] × (DIMENSION_WEIGHTS[h][d] ?? 0))
   *
   * Dimensions not listed in a house's weight map contribute 0.
   * Negative weights (e.g. Hufflepuff's Cunning: -0.3) reduce the score when
   * the corresponding dimension score is positive (Req 4.2, 4.3, 4.6).
   *
   * @returns {{ gryffindor: number, hufflepuff: number, ravenclaw: number, slytherin: number }}
   */
  function computeHouseScores() {
    const houseScores = {};
    for (const house of Object.keys(DIMENSION_WEIGHTS)) {
      let score = 0;
      for (const [dimension, dimScore] of Object.entries(dimensionScores)) {
        score += dimScore * (DIMENSION_WEIGHTS[house][dimension] ?? 0);
      }
      houseScores[house] = score;
    }
    return houseScores;
  }

  // ─── House Assignment ─────────────────────────

  /**
   * Assigns the user to the house with the strictly maximum score (Req 4.7).
   *
   * Iterates over the four house keys in alphabetical order so that ties
   * (including the all-zero case) resolve to 'gryffindor' as the alphabetical
   * fallback — the first key encountered when all scores are equal.
   *
   * @param {{ gryffindor: number, hufflepuff: number, ravenclaw: number, slytherin: number }} houseScores
   * @returns {string} The key of the winning house (e.g. 'gryffindor').
   */
  function assignHouse(houseScores) {
    // Sort keys alphabetically so ties always resolve to the first alphabetical key.
    const sortedKeys = Object.keys(houseScores).sort();
    let winnerKey = sortedKeys[0];
    let maxScore = houseScores[winnerKey];

    for (let i = 1; i < sortedKeys.length; i++) {
      const key = sortedKeys[i];
      if (houseScores[key] > maxScore) {
        maxScore = houseScores[key];
        winnerKey = key;
      }
    }

    return winnerKey;
  }

  /**
   * Determines whether a tiebreaker question is needed (Req 4.8).
   *
   * Sorts the four house scores descending and computes the ratio of the top
   * score to the second-highest score. Returns `true` when that ratio is below
   * CONFIDENCE_THRESHOLD (1.5), meaning the result is too close to call.
   *
   * Edge cases:
   * - If the second-highest score is 0 or negative, the top house is clearly
   *   dominant (no meaningful competition), so no tiebreaker is needed.
   *
   * @param {{ gryffindor: number, hufflepuff: number, ravenclaw: number, slytherin: number }} houseScores
   * @returns {boolean} `true` if a tiebreaker is needed, `false` otherwise.
   */
  function needsTiebreaker(houseScores) {
    const sorted = Object.values(houseScores).sort((a, b) => b - a);
    const top = sorted[0];
    const second = sorted[1];

    // If second is 0 or negative, top is clearly dominant — no tiebreaker needed.
    if (second <= 0) return false;

    return (top / second) < CONFIDENCE_THRESHOLD;
  }

  // ─── Test Exposure ────────────────────────────
  // Expose pure functions for property-based testing (sorting-hat.test.html).
  // This object is only used by the test harness and has no effect on normal app operation.
  window._sortingHatTest = {
    // Persistence
    saveResult,
    loadSavedResult,
    clearResult,
    saveLastIndices,
    loadLastIndices,
    // Scoring
    applyScoreVector,
    computeHouseScores,
    getDimensionScores: () => dimensionScores,
    resetDimensionScores: () => {
      for (const key of Object.keys(dimensionScores)) dimensionScores[key] = 0;
    },
    // House Assignment
    assignHouse,
    needsTiebreaker,
    // Constants
    HOUSE_DATA,
    DIMENSION_WEIGHTS,
    QUESTION_BANK,
    CONFIDENCE_THRESHOLD,
  };

})();
