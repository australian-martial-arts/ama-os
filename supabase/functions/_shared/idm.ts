// 9 Dec 2026 (Tate): IDM, AMA's helper programme (the "Leadership Development Program" booklet), in the Member Hub.
// The booklet's words, in order: getting started (welcome, is it right for me, commitment and rules, student safety, the
// safeguarding course), then the four levels. A level's checklist opens once the one before it is passed by an instructor.
// Keys are kept stable: instructor sign-offs are stored against them.

export type Item = { k: string; t: string };
export type Level = { k: string; t: string; sub: string; goal: string; means: string; items: Item[] };

export const IDM_NAME = "IDM Leadership";

export const WELCOME = [
  "Welcome to an exciting step in your martial arts journey! Being accepted into the Leadership Program is a big deal. It means your instructors see something special in you: your attitude, effort, and potential to become an amazing role model for others.",
  "The Leadership Development Program was developed over many years by our experienced Head Instructors to develop leadership skills: improved confidence, high level presentation skills, positive and respectful teaching skills and focus to achieve your best, not only in martial arts but in every aspect of your life.",
  "This program is about much more than helping in class. It's about building real-life skills that will help you succeed everywhere: at school, in future jobs, and in everyday life. As a leader, you'll learn how to communicate with people of all ages, solve problems, stay organised, and lead with confidence and a positive attitude.",
  "One of the best parts of the program is working with younger students. Helping kids learn new skills, grow in confidence, and achieve their goals is incredibly rewarding, and a lot of fun! You'll learn how to encourage, support, and guide others while helping create an awesome class environment.",
  "Being part of the Leadership Team is a respected position. Students will look up to you and want to be like you, and you'll have the opportunity to inspire others while continuing to grow yourself.",
  "No one is guaranteed a paid position: we do it because we love it. It is an amazing way to give back to the community. Most importantly, you'll become part of an amazing team of leaders who train together, support each other, and help make our academy an incredible place to be.",
  "We're excited to have you on the team!",
];

export const OVERVIEW = [
  "Work with an instructor to find a suitable time (or times) to commit to regular weekly sessions. The more you do, the faster you will develop.",
  "Attend the LDP meetings, which you will find out about through our WhatsApp group. You and your parents (if you are under 18) can join the group.",
  "Complete your weekly log and reflections (in the log below).",
  "Ask your instructor for feedback regularly.",
  "Complete the online training.",
  "Assessments can be scheduled during school holidays. Book in with your lead teacher if you feel you are ready and have completed your minimum requirements.",
];

export const ASK = [ // "Is the Leadership Program right for me?": written answers
  { k: "why", t: "Why do you want to become a leader at AMA?" },
  { k: "excites", t: "What excites you most about helping other students learn martial arts?" },
  { k: "feel", t: "How do you think students should feel after working with you?" },
];
export const AGREE = [ // ticked by the student
  { k: "giveback", t: "I would like to give back and help the AMA community." },
  { k: "allages", t: "I would like to build skills for working with people of all ages." },
  { k: "volunteer", t: "I understand that I would undertake this role on a volunteer basis, that mentoring and training will be provided to develop the skills I need to become a leader, and that no one is guaranteed a paid position." },
  { k: "effort", t: "I understand that I will get out what I put into the sessions, and I am happy to keep a black belt attitude in all things that come my way." },
  { k: "model", t: "I am ready to be a good role model at martial arts, at home and in other activities." },
  { k: "time", t: "I am happy to prioritise my time and commitments around LDP." },
];

export const RULES = [
  "Arrival for classes: arrive at the latest 15 minutes before your class time. Use the first 5 minutes to get to know your role.",
  "Recording attendance: it is your responsibility to record the time you start and finish (in the log below) and to reflect on your journey to becoming a great leader.",
  "LDP meetings are compulsory. Check the WhatsApp group regularly to stay on top of them.",
  "Uniform and appearance: the LDP uniform (red uniform) and belt with the club logo, neat and tidy, always. Wear the AMA red jacket on cold days. Hair and face professional, clean and tidy. Pants and shirts are not rolled up.",
  "Issues: deal with issues as soon as possible, ideally before they become a problem. A professional chat with a head instructor of your choice can help; email info@australianmartialarts.com.au to make a time. Talk with peers in a professional way and take any issues to your head instructors.",
  "Covering each other: you don't need to replace yourself, but message the instructor in charge as early as possible, out of respect.",
  "Dating policy: AMA has a strict no dating policy between instructors.",
  "Social media: all social media, public and private, should reflect the positive and healthy environment the Academy encourages.",
  "Training and grading: leaders train in at least two sessions a week and grade like all other members, including level and dan gradings.",
  "Bullying and harassment: everyone should be treated with respect. If you feel this hasn't happened, talk to a head instructor as early as possible. Your safety and happiness matter most to us.",
  "Being a role model: always set your best example, at home, school, uni, everywhere. Our members will see you even if you don't see them.",
  "Assisting in gradings: attend and perform at demonstrations and gradings, and be involved as much as possible with a great attitude. The more you put in, the more you get out.",
  "Try your best! At AMA we always strive to improve and meet best practice. Our instructors are open and excited to develop their instructing skills and move with the times.",
];

export const SAFETY_INTRO = "You will be assisting students younger than you. You do not hold a duty of care for these students: the Head Instructor and Senior Instructors are responsible for the safety and supervision of all students during classes. If any issue comes up, or something needs attention, tell a Head or Senior Instructor straight away.";
export const SAFETY = [
  "Toilet breaks and leaving the mats: don't give students permission to leave the mats or take them to the bathroom. If a student asks, tell a Head or Senior Instructor straight away. Only take a student to the toilet if a senior instructor has said so, and then stay in public view and never enter the cubicle. Where possible, ask a parent to go with the child.",
  "Supervision on the mats: students must not leave the training area unless a Head Instructor says so. If you see a student leaving the mats, tell an instructor straight away.",
  "Appropriate physical contact: only use appropriate touch when helping with a technique. Always ask the student's permission first, and only when it is needed and professional.",
  "Student wellbeing: if a student seems upset, injured, or needs extra support, tell a Senior Instructor straight away.",
  "Mandatory reporting and safeguarding: the safety and wellbeing of students comes first. If you notice any sign of harm, neglect, inappropriate behaviour, or anything that worries you about a student's safety, report it to a Head Instructor straight away. Don't investigate or handle it yourself: always pass it on.",
  "No one-on-one situations: avoid being alone with a student in a private or closed space. Keep to open, visible areas with other instructors or students around.",
  "Professional boundaries: keep clear, professional relationships with all students. No personal conversations that are inappropriate or unrelated, and no contact with students on personal social media or outside class.",
  "Injury and first aid: if a student is hurt, stop the activity, tell a Head or Senior Instructor, and don't give treatment beyond your training.",
  "Photos and privacy: don't take photos or videos of students unless the Head Instructor has said so, in line with club policy.",
  "Clear communication: give instructions that are right for the student's age, respectful and easy to understand. Never use language that could seem aggressive, demeaning or inappropriate.",
  "Bullying and behaviour: if you see bullying, leaving someone out, or inappropriate behaviour between students, tell a Senior Instructor straight away. A safe, respectful place is everyone's job.",
];
export const COURSE = { t: "Safeguarding Children and Young People in Sport: induction course", url: "https://www.playbytherules.net.au/elearning-scenarios/safeguarding-children-and-young-people-sport-induction-course" };

// Roles and duties across all levels (ticked by an instructor, any time)
export const EVERY: { t: string; sub?: string; items: Item[] }[] = [
  { t: "Presentation", items: [
    { k: "p1", t: "Always stands with good posture, confidently (no leaning on walls or crouching)" },
    { k: "p2", t: "Smiles appropriately" },
    { k: "p3", t: "Positions themselves in a way that helps the students in the class" },
    { k: "p4", t: "Positive and welcoming body language" } ] },
  { t: "Duties: knowledge", sub: "Understands the task", items: [
    { k: "dk1", t: "Water restock" }, { k: "dk2", t: "Bathroom check: paper towels, soap, toilet paper, tidy floors and benches" },
    { k: "dk3", t: "Black mats and entry way swept" }, { k: "dk4", t: "Tidies the shoe cabinet" },
    { k: "dk5", t: "Tidies the classroom, value chat room and equipment before and after class" } ] },
  { t: "Duties: ownership", sub: "Does the task on their own", items: [
    { k: "do1", t: "Water restock" }, { k: "do2", t: "Bathroom check: paper towels, soap, toilet paper, tidy floors and benches" },
    { k: "do3", t: "Black mats and entry way swept" }, { k: "do4", t: "Tidies the shoe cabinet" },
    { k: "do5", t: "Tidies the classroom, value chat room and equipment before and after class" } ] },
  { t: "Positive and safe student relationships", items: [
    { k: "r1", t: "Knows their students' names, uses them, and knows one thing each is interested in" },
    { k: "r2", t: "Uses appropriate touch only (only to help get a technique right, and asks permission first)" },
    { k: "r3", t: "Comforts a child appropriately when needed" },
    { k: "r4", t: "Tells a senior instructor when a student needs help or is upset" },
    { k: "r5", t: "Tells a senior instructor when a child has gone to the bathroom, and makes sure an appropriate adult went with them" } ] },
];

export const LEVELS: Level[] = [
  { k: "bronze", t: "Bronze", sub: "Individual instruction leadership", goal: "To consistently lead yourself with professionalism, positivity, awareness and care. You are a role model for students.",
    means: "At Bronze, leadership begins with your own personal responsibility. Before leading others, you show you can manage yourself: your attitude, presentation, energy and consistency. This level is about building positive relationships with students. Can you be relied on to show up prepared, positive and proactive without needing reminders? Strong self-leadership is the foundation for every higher level.",
    items: [
      { k: "b1", t: "Arrives on time, in full and correct uniform" }, { k: "b2", t: "Keeps a professional presentation and hygiene" },
      { k: "b3", t: "Responds with answers to questions (Attention! Respect!)" }, { k: "b4", t: "Shows a positive attitude at all times" },
      { k: "b5", t: "Knows students' names" }, { k: "b6", t: "Builds positive relationships with students" },
      { k: "b7", t: "Greets students before class (high five, hello, asks about things they're interested in)" },
      { k: "b8", t: "Acknowledges students at the end of class: high fives and thanks them for coming" },
      { k: "b9", t: "Ties belts without being asked" }, { k: "b10", t: "Greets parents and confidently introduces themselves" },
      { k: "b11", t: "Leads by example in behaviour and effort" }, { k: "b12", t: "Can confidently correct basic techniques (guard, stance, kicks and so on)" },
      { k: "b13", t: "Can give praise and something to work on" }, { k: "b14", t: "Encourages students to sit, stand and focus when the instructor is explaining" },
      { k: "b15", t: "Keeps emotional control (no complaining, gossip or negative talk)" }, { k: "b16", t: "Shows awareness of what is happening in the room" },
      { k: "b17", t: "Understands belt progression" } ] },
  { k: "silver", t: "Silver", sub: "Small group leadership", goal: "To take responsibility for a small group of 2 to 4 students.",
    means: "At Silver, you begin to lead your own group of students as well as being a class helper. You are working towards being responsible for two to four students at a time: their progress, behaviour and a positive experience (will they want to come back?). This level takes initiative: seeing who needs help, stepping in confidently, and creating a positive place to learn.",
    items: [
      { k: "s1", t: "Knows the curriculum of the week and has asked the Senior Instructor any questions" }, { k: "s2", t: "Checks students are ready for class" },
      { k: "s3", t: "Identifies students who need extra support" }, { k: "s4", t: "Confidently manages 2 or 3 students on their own" },
      { k: "s5", t: "Runs a short, focused mini-session within class" }, { k: "s6", t: "Keeps a small group engaged and on task" },
      { k: "s7", t: "Works towards bringing them back into the class with the Senior Instructor's help" }, { k: "s8", t: "Corrects technique clearly and patiently" },
      { k: "s9", t: "Changes the explanation when a student doesn't understand" },
      { k: "s10", t: "Acknowledges students at the end of class, high fives, thanks them for coming and gives specific praise" },
      { k: "s11", t: "Handles minor behaviour issues appropriately" }, { k: "s12", t: "Encourages frustrated students positively" },
      { k: "s13", t: "Encourages students to sit, stand and focus when the instructor is explaining" }, { k: "s14", t: "Confidently hands out stickers and stripes without being asked" },
      { k: "s15", t: "Reinforces academy standards in the group (find your spot, eyes are for looking, ears are for listening, body strong, kind hands)" },
      { k: "s16", t: "Successfully brings students back into the main class" } ] },
  { k: "gold", t: "Gold", sub: "Large group leadership", goal: "To lead a large group of 4 to 8 students on your own, with confidence and control.",
    means: "At Gold, you lead larger groups and full class activities. You show confidence, clear communication, and can manage energy and structure. You balance whole-group teaching while still noticing the students who need a correction. At this level you add real value to the classes and the students in them.",
    items: [
      { k: "g1", t: "Knows the curriculum of the week and has asked the Senior Instructor any questions" }, { k: "g2", t: "Confidently does the meet and greet and encourages students to log in" },
      { k: "g3", t: "Knows how the belts progress in the program and what each student needs to know" }, { k: "g4", t: "Leads 4 to 8 students confidently" },
      { k: "g5", t: "Identifies students who need extra support" }, { k: "g6", t: "Runs a full activity (stretches, a game, a section of the class)" },
      { k: "g7", t: "Gives clear, loud and confident instructions" }, { k: "g8", t: "Demonstrates techniques accurately" },
      { k: "g9", t: "Keeps group control and structure" }, { k: "g10", t: "Manages transitions smoothly" },
      { k: "g11", t: "Reinforces academy standards (find your spot, eyes are for looking, ears are for listening, body strong, kind hands)" },
      { k: "g12", t: "Gives individual corrections during group instruction" }, { k: "g13", t: "Keeps the class energy and momentum up" } ] },
  { k: "platinum", t: "Platinum", sub: "Whole academy leadership", goal: "To be a leader of the whole Academy, beyond classes.",
    means: "At Platinum, leadership goes beyond the mat. You are a big picture thinker, responsible for the full class experience, parent communication, mentoring others, positive relationships with parents and representing the academy's culture and values. You understand how the academy runs, know the events coming up and where to find information, and are professional in every interaction.",
    items: [
      { k: "pl1", t: "Confidently does the meet and greet and encourages students to log in" }, { k: "pl2", t: "Leads an entire class and value chats on their own" },
      { k: "pl3", t: "Manages student behaviour confidently and fairly" }, { k: "pl4", t: "Builds strong, positive relationships with students and parents" },
      { k: "pl5", t: "Gives constructive and positive feedback to parents" }, { k: "pl6", t: "Handles parent questions with confidence and clarity" },
      { k: "pl7", t: "Knows when and how to refer parents to the right staff member" }, { k: "pl8", t: "Knows how to take a message on the phone" },
      { k: "pl9", t: "Shows strong customer service skills" }, { k: "pl10", t: "Understands the academy's programs and classes" },
      { k: "pl11", t: "Represents academy standards inside and outside class" }, { k: "pl12", t: "Mentors and supports leaders at lower levels" } ] },
];

export const STEPS = ["welcome", "rules", "safety", "course"] as const;
export const allKeys = () => new Set([...EVERY.flatMap((g) => g.items.map((i) => i.k)), ...LEVELS.flatMap((l) => l.items.map((i) => i.k))]);
export const content = () => ({ name: IDM_NAME, welcome: WELCOME, overview: OVERVIEW, ask: ASK, agree: AGREE, rules: RULES, safetyIntro: SAFETY_INTRO, safety: SAFETY, course: COURSE, every: EVERY, levels: LEVELS });
