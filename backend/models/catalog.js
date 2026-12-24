// Keep course slugs and lesson order stable. Use a new slug for a new assessment version.
function lesson(title, body, example, practice, answer) {
  return { title, body, example, practice, answer };
}
function question(prompt, options, correct, why) {
  return { prompt, options, correct, why };
}
module.exports = [
  ...require('./curriculum'),
  {
    slug: 'workshops',
    title: 'Workshop design',
    category: 'Facilitation',
    minutes: 15,
    summary:
      'Turn a topic into a hands-on session with a clear goal, guided practice and useful feedback.',
    lessons: [
      lesson(
        'Set a measurable goal',
        'Imagine two teachers scoring the same reply. If the goal only says to understand support, one may reward politeness while the other looks for a deadline. A measurable goal tells both teachers what evidence to look for.\n\nStart with a task your learners need to perform on the job. Write a goal with three parts. Describe the conditions, the action you can observe and the standard for success. Then design a short assessment that directly checks that action.\n\nThe complaint supplies the starting condition. Writing the reply is the action. Set a five-minute timer, then underline the acknowledgement, next step and promised update. A friendly reply missing that last detail still needs revision.',
        'Vague goal\nUnderstand customer support.\n\nMeasurable goal\nGiven a complaint, draft a reply in five minutes that acknowledges the issue, proposes a next step and states a follow-up time.',
        'Rewrite “Learn to present data” for an audience of new managers. Include a success criterion.',
        'Given a weekly sales chart, deliver a one-minute update that states the trend, cites one accurate figure and recommends one action. A peer can check those three items.',
      ),
      lesson(
        'Move from a demo to practice',
        'A demonstration shows what good work looks like. Guided practice lets a beginner attempt the work with help. Independent practice reveals which decisions they can make alone.\n\nModel one example while explaining your decisions. Next, ask the group to work through a similar case with prompts. Finally, give each learner a fresh case without prompts. The change of example shows whether learners can transfer the skill.\n\nUse a delayed parcel for the demonstration and a late refund for the pair exercise. At minute ten, remove the checklist and give each person a billing error. Bring the checklist back for review so learners can spot the parts they missed.',
        '20-minute agenda\n0–4 min    Model a reply and explain each choice.\n4–10 min   Draft a second reply in pairs with a checklist.\n10–15 min  Write a reply individually for a new case.\n15–20 min  Review against the checklist and revise.',
        'Your learners copy your example perfectly but struggle with an unfamiliar complaint. How would you adjust the paired exercise?',
        'Vary one detail, such as a delay with an unknown resolution date. Ask pairs to explain how it changes the follow-up promise. Remove the prompts for the final task.',
      ),
      lesson(
        'Give actionable feedback',
        'Feedback gives the learner a specific change to try on the next attempt. Saying a response is weak leaves the writer guessing whether to change its tone, its facts or its length.\n\nUse the same criteria you set in the goal to review the work. Name one observable detail, explain its effect, then ask for one revision. Give learners time to retry immediately. Compare the new work with the original using the same checklist.\n\nRead the draft as the customer. When should you check back? The first version gives no time. The revised reply promises an update by 4 pm, which the agent can control even if the package is still in transit.',
        'Draft\n“We are looking into your request.”\n\nFeedback\n“You gave a next step but no update time. The customer may need to chase us. Add a specific time for the next update.”\n\nRevision\n“I will check the shipment and update you by 4 pm today.”',
        'A learner reports a sales trend and recommends an action but gives no number. Write one sentence of feedback.',
        '“You explained the trend clearly. Add one weekly sales figure so the team can judge the size of the change.” Ask for a second attempt and listen for an accurate figure.',
      ),
    ],
    questions: [
      question(
        'Which goal is easiest to assess directly?',
        [
          'Know the reporting process',
          'Write a report with all three required sections in ten minutes',
          'Appreciate clear writing',
        ],
        1,
        'The report is observable and has explicit criteria and a time limit.',
      ),
      question(
        'What should follow a demonstration for beginners?',
        [
          'A guided attempt on a similar case',
          'An unrelated advanced lecture',
          'A satisfaction survey',
        ],
        0,
        'Guided practice lets learners apply the demonstrated decisions with support.',
      ),
      question(
        'Which activity best checks independent performance?',
        [
          'Copying the instructor’s answer',
          'Reading the checklist aloud',
          'Handling a new case without prompts',
        ],
        2,
        'A new task without prompts tests whether the learner can transfer the skill.',
      ),
      question(
        'A reply lacks a deadline. Which feedback gives a clear next step?',
        [
          'Be more professional',
          'Add a time for the next update so the client knows when to expect it',
          'You need more practice',
        ],
        1,
        'It identifies the gap, its effect and a specific revision.',
      ),
      question(
        'How should you check improvement after feedback?',
        [
          'Score the revised work against the original criteria',
          'Count how many slides were shown',
          'Ask whether the room was comfortable',
        ],
        0,
        'Consistent criteria let you compare the two attempts.',
      ),
    ],
  },
  {
    slug: 'python',
    title: 'Python fundamentals',
    category: 'Programming',
    minutes: 20,
    summary:
      'Build a small score tracker using lists, conditions, loops and reusable functions.',
    lessons: [
      lesson(
        'Store and summarize scores',
        'Suppose three students take a quiz. A list keeps their results together in order. The mean describes what each student would receive if the total marks were shared equally.\n\nA variable gives a value a name. Use square brackets for a list of scores. Positions start at zero, so scores[1] reads the second item. Add the values with sum and count them with len. Divide the sum by the count to get the average. Check that the list contains scores before dividing.\n\nThe first position is index 0, so the first print shows 60. There are three entries. Python treats a nonempty list as true, so it computes 60 + 80 + 100 = 240 and divides by 3. With an empty list, the first lookup would fail. Move that lookup inside the same guard if empty input is possible.',
        'scores = [60, 80, 100]\nprint(scores[0])  # 60\nprint(len(scores))  # 3\nif scores:\n    print(sum(scores) / len(scores))  # 80.0',
        'Replace the scores with [40, 70, 100]. Predict the second item, the sum and the average.',
        'scores[1] is 70. The sum is 210, and 210 divided by 3 gives 70.0. An empty list skips the indented print inside the if block.',
      ),
      lesson(
        'Count passing attempts',
        'Imagine marking a tally beside each passing paper. A counter stores the number of marks so far. A loop repeats the decision for each paper, even when the class size changes.\n\nA for loop visits each item once. Start a counter at zero before the loop. Inside it, use an if condition to select passing scores. The operator >= includes the cutoff. Indentation determines which lines run inside each block.\n\nAt 79 the test is false and passed stays at 0. At 80 equality counts, so passed += 1 changes it to 1. At 91 it becomes 2. The final print aligns with for, so it runs once after all three decisions.',
        'scores = [79, 80, 91]\npassed = 0\nfor score in scores:\n    if score >= 80:\n        passed += 1\nprint(passed)  # 2',
        'Trace the program for [80, 75, 80, 95]. What changes if you use > instead of >=?',
        'The counter goes from 0 to 1, stays at 1, then reaches 2 and 3. With >, only 95 passes, so the result is 1.',
      ),
      lesson(
        'Write a reusable function',
        'A function gives a calculation a name so several classes can use the same rule. The values supplied in parentheses when you call it are arguments. Each call gets a fresh counter.\n\nDefine a function with def. The parameters are local names for its inputs. A default parameter applies when the caller omits that argument. Return the result after the loop so every score is checked. Unlike print, return sends the value back to the caller.\n\nFor the first call, the missing cutoff takes the default 80. Both 80 and 90 qualify. The second call supplies 90, leaving one pass. Moving return inside the loop would end the call after checking only 70.',
        'def count_passes(scores, cutoff=80):\n    total = 0\n    for score in scores:\n        if score >= cutoff:\n            total += 1\n    return total\n\nprint(count_passes([70, 80, 90]))  # 2\nprint(count_passes([70, 80, 90], 90))  # 1',
        'Test the function mentally with an empty list and with [60, 60] at a cutoff of 60. Why is return outside the loop?',
        'An empty list returns 0. Both equal scores pass the second test, giving 2. Returning inside the loop would stop the function during the first iteration.',
      ),
    ],
    questions: [
      question(
        'For scores = [55, 70, 95], what is scores[1]?',
        ['55', '95', '70'],
        2,
        'Python starts indexing at zero, so index 1 is the second item.',
      ),
      question(
        'Which expression gives the mean of a nonempty list of numbers?',
        [
          'sum(scores) / len(scores)',
          'len(scores) / sum(scores)',
          'sum(scores)',
        ],
        0,
        'The mean is the sum divided by the number of values.',
      ),
      question(
        'How many values in [60, 80, 81, 80] satisfy score >= 80?',
        ['1', '2', '3'],
        2,
        'Each 80 and the 81 qualify.',
      ),
      question(
        'Where should a running counter be initialized to zero?',
        ['Inside every iteration', 'Once before the loop', 'After the loop'],
        1,
        'Initializing before the loop preserves the accumulated count.',
      ),
      question(
        'A function returns total inside the first iteration. What happens?',
        [
          'It stops before processing the remaining items',
          'It prints every item',
          'It automatically sums all values',
        ],
        0,
        'A return statement exits the function immediately.',
      ),
    ],
  },
  {
    slug: 'sql',
    title: 'SQL for reporting',
    category: 'Data analysis',
    minutes: 20,
    summary:
      'Query a training database, compare cohorts and combine attendance records with trainer names.',
    lessons: [
      lesson(
        'Filter and sort records',
        'A row holds the facts about one session. A column holds one kind of fact, such as seat capacity. Filtering chooses which sessions qualify, while sorting decides which qualifying session you see first.\n\nConsider a table called sessions with one row per workshop. SELECT chooses the columns to display. FROM identifies the table. WHERE tests individual rows before sorting. ORDER BY sorts in ascending order by default. Use DESC for largest first and a second sort key to resolve ties.\n\nCompare each capacity with 30. The SQL row qualifies exactly, the 22-seat Python row drops out and the 40-seat Python row qualifies. Descending order puts Python first. If both capacities were 30, the lower id would put SQL first.',
        'id   trainer_id   topic    seats\n1    7            SQL      30\n2    8            Python   22\n3    7            Python   40\n\nSELECT topic, seats\nFROM sessions\nWHERE seats >= 30\nORDER BY seats DESC, id ASC;',
        'Which rows appear first and second? How would you show only Python workshops?',
        "Python with 40 seats comes first, followed by SQL with 30. Replace the condition with WHERE topic = 'Python' to see the two Python workshops.",
      ),
      lesson(
        'Compare groups',
        'Suppose you need a single line for each topic even when several workshops teach it. Grouping places rows with the same topic together. An aggregate function calculates one result from all rows in a group.\n\nGROUP BY makes one group for each distinct value. COUNT(*) counts rows in each group, and SUM adds numeric values. WHERE removes individual rows before grouping. HAVING removes groups after aggregation. Use the same three workshop rows from lesson one.\n\nUsing the previous table, Python has two rows with 22 and 40 seats. COUNT gives 2 and SUM gives 62. SQL has one row, so HAVING removes that group. Filtering individual rows by capacity first could change both totals.',
        'SELECT topic, COUNT(*) AS workshops, SUM(seats) AS capacity\nFROM sessions\nGROUP BY topic\nHAVING COUNT(*) >= 2;\n\n-- Python | 2 | 62',
        'If you insert WHERE seats >= 30 before GROUP BY, which groups still meet the HAVING condition?',
        'None. Removing the 22-seat workshop leaves SQL and Python with one row each. Neither group reaches two workshops.',
      ),
      lesson(
        'Join related tables',
        'A trainer may teach several workshops or have none scheduled. The sessions table records a trainer identifier so a name can be stored once in the trainers table. A join connects rows using that shared value.\n\nMatch each session to its trainer using a shared identifier. An INNER JOIN keeps only matches. A LEFT JOIN keeps every row from the left table, even trainers with no sessions. For an unmatched trainer the session columns are NULL. COUNT(s.id) ignores those NULLs, whereas COUNT(*) counts the placeholder row.\n\nTrainer 7 matches two sessions and trainer 8 matches one. Trainer 9 has no match, so the left join keeps one row with empty SQL NULL values on the session side. COUNT(s.id) skips the missing value and gives zero. COUNT(*) would count the retained row and incorrectly suggest one workshop.',
        'SELECT t.name, COUNT(s.id) AS workshops\nFROM trainers AS t\nLEFT JOIN sessions AS s ON t.id = s.trainer_id\nGROUP BY t.id, t.name;\n\n-- Trainers 7, 8 and 9 have 2, 1 and 0 workshops.',
        'Write a condition to keep only trainers with zero workshops. Why group by the ID as well as the name?',
        'Add HAVING COUNT(s.id) = 0 after GROUP BY. Including the unique ID keeps two trainers with the same name in separate groups.',
      ),
    ],
    questions: [
      question(
        'Which clause removes individual workshops before grouping?',
        ['HAVING', 'WHERE', 'ORDER BY'],
        1,
        'WHERE filters individual rows before aggregation.',
      ),
      question(
        'How do you show the largest capacity first?',
        ['ORDER BY seats DESC', 'ORDER BY seats ASC', 'GROUP BY seats'],
        0,
        'DESC sorts values from high to low.',
      ),
      question(
        'Which clause keeps topics with at least three sessions after grouping?',
        ['WHERE seats >= 3', 'ORDER BY COUNT(*)', 'HAVING COUNT(*) >= 3'],
        2,
        'HAVING evaluates the group count.',
      ),
      question(
        'Which join preserves trainers without sessions when trainers is the left table?',
        ['INNER JOIN', 'LEFT JOIN', 'CROSS JOIN'],
        1,
        'A left join retains each left row and uses NULLs for missing matches.',
      ),
      question(
        'After that left join, how do you count actual sessions per trainer?',
        ['COUNT(*)', 'COUNT(t.id)', 'COUNT(s.id)'],
        2,
        'The non-null session ID is present only for real matches.',
      ),
    ],
  },
];
