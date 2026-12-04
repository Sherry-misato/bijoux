export const recommendationVersion = "rules-1";
export const recommendationWeights = {
  context: 30, satisfaction: 25, preferences: 20, environment: 15, diversity: 10,
};
export type Weights = { [K in keyof typeof recommendationWeights]: number };
