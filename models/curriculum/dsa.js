const fs = require("node:fs");
const path = require("node:path");

const rows = fs
  .readFileSync(path.join(__dirname, "dsa.txt"), "utf8")
  .trim()
  .split(/\r?\n/);
function build(language) {
  const java = language === "Java";
  const lessons = [];
  let stage;
  for (const row of rows) {
    if (row.startsWith("# ")) {
      stage = row.slice(2);
      continue;
    }
    const fields = row.replaceAll("¶", "\n").split("~");
    if (!stage || fields.length !== 7 || fields.some((f) => !f.trim()))
      throw Error("Invalid DSA row " + row);
    const [title, body, j, p, output, practice, answer] = fields;
    const example = java
      ? "import java.util.*;\nclass Main {\n  public static void main(String[] args) {\n    " +
        j.replaceAll("\n", "\n    ") +
        "\n  }\n}"
      : p;
    const setup = java
      ? "Save as Main.java and run java Main.java with JDK 17 or later."
      : "Save as lesson.py and run python lesson.py with Python 3.10 or later.";
    lessons.push({
      stage,
      title,
      body,
      example,
      output,
      practice,
      answer,
      setup,
    });
  }
  lessons.push({
    stage: "Final project",
    title: "Course route planner",
    body:
      "Draw one circle per course. An arrow from A to B means you must finish A before starting B. A topological order lists the circles with every arrow pointing forward. A cycle would make this impossible because each course in the cycle waits for another.\n\nBuild a command-line planner in " +
      language +
      ". Each course has a unique name, a duration and zero or more prerequisites. Independent courses may run at the same time. A course starts when its last prerequisite finishes. Process courses in topological order so all prerequisite finish times are known.\n\nStart at day 0. Foundations finishes at 2, unlocking Arrays and Strings together. Arrays finishes at 2 + 3 = 5 and Strings at 2 + 1 = 3. Projects waits until the later finish, day 5, then takes two days. The plan lasts seven days. Adding every duration would count one day of parallel work twice.",
    example:
      "Foundations  2 days\nArrays       3 days   requires Foundations\nStrings      1 day    requires Foundations\nProjects     2 days   requires Arrays, Strings",
    practice:
      "Parse records into an adjacency list. Reject unknown names, duplicate names and cycles. Print one valid order, the earliest completion time and a longest prerequisite chain. Write tests for independent courses, a diamond, a cycle and empty input. Explain the cost.",
    answer:
      "Queue roots. Store finish[v] as duration[v] plus the maximum finish of its parents, using zero for roots. Track which parent supplied the maximum. Reverse those links from the latest finish. Expect Foundations → Arrays → Projects and 7 days. Reject a cycle if fewer than V vertices finish. Empty input takes zero days. With indexed edges, processing takes O(V+E) time and space.",
  });
  const quiz = java
    ? [
        [
          "Which Java deque operation removes the newest item added by push?",
          ["peek", "pop", "addLast"],
          1,
          "push inserts at the front and pop removes from the front.",
        ],
        [
          "Which Java collection retrieves the smallest integer at its head by default?",
          ["PriorityQueue<Integer>", "HashSet<Integer>", "ArrayList<Integer>"],
          0,
          "A natural-order priority queue puts the minimum at the head.",
        ],
      ]
    : [
        [
          "Which deque call serves the oldest item after repeated append calls?",
          ["pop()", "clear()", "popleft()"],
          2,
          "append adds to the right and popleft removes from the left.",
        ],
        [
          "What does heapq.heappop return from a nonempty standard min heap?",
          ["The minimum", "The last inserted value", "The maximum"],
          0,
          "The smallest item sits at the root of a min heap.",
        ],
      ];
  quiz.push(
    [
      "Which search finds the fewest edges between vertices in an unweighted graph?",
      ["Depth-first search", "Breadth-first search", "Binary search"],
      1,
      "Breadth-first exploration discovers vertices in increasing distance layers.",
    ],
    [
      "What is the lower bound index of 4 in [1,4,4,8] using zero-based indexing?",
      ["3", "2", "1"],
      2,
      "The first value at least 4 is at index 1.",
    ],
    [
      "Why scan capacities downward in one-dimensional zero-one knapsack?",
      [
        "To sort weights",
        "To avoid reusing the current item",
        "To eliminate the table",
      ],
      1,
      "Smaller capacities still represent the previous set of items.",
    ],
  );
  return {
    slug: language.toLowerCase() + "-dsa",
    title: language + " DSA",
    category: "Data structures and algorithms",
    mark: java ? "J" : "Py",
    summary:
      "Learn data structures and algorithms in " +
      language +
      " from arrays and Big O to graph traversal, dynamic programming and a course planner.",
    minutes: (lessons.length - 1) * 25 + 120,
    lessons,
    questions: quiz.map(([prompt, options, correct, why]) => ({
      prompt,
      options,
      correct,
      why,
    })),
  };
}
module.exports = [build("Java"), build("Python")];
