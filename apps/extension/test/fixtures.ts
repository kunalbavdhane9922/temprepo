export const leetCodeFixtures = {
  normalProblem: {
    url: "https://leetcode.com/problems/two-sum/",
    selectors: {
      "[data-cy='question-title']": "1. Two Sum",
      "[data-difficulty]": "Easy",
      "[data-cy='code-editor'] .monaco-editor": "",
      "#app": ""
    }
  },
  afterSpaNavigation: {
    url: "https://leetcode.com/problems/add-two-numbers/",
    selectors: {
      "h1": "2. Add Two Numbers",
      "#app": ""
    }
  },
  changedResultContainer: {
    selector: "[data-cy='result-container']",
    text: "Runtime Error"
  },
  missingMetadata: {
    url: "https://leetcode.com/problems/valid-parentheses/",
    selectors: { "#app": "" }
  },
  changedButtonLabel: {
    text: "Run",
    ariaLabel: ""
  }
} as const;
