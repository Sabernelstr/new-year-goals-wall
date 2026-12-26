export const CATEGORIES = [
  "Health",
  "Money",
  "Career",
  "Business",
  "Learning",
  "Family",
  "Faith",
  "Creativity",
  "Personal",
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Goal {
  id: number;
  name: string;
  goal: string;
  category: Category;
  deadlineMonth: number | null;
  createdAt: string;
  cheerCount: number;
  cheeredByMe: boolean;
  mine: boolean;
  isFounder: boolean;
  claimed: boolean;
}

export interface ListResult {
  goals: Goal[];
  total: number;
  totalCheers: number;
  categoryCounts: { category: Category; count: number }[];
  myGoal: Goal | null;
  devMode: boolean;
}

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
