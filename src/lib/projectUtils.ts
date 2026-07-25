import type { Project } from '../types';

export function normalizeTaskWeightages<T extends { weightage: number }>(tasks: T[]): T[] {
  const total = tasks.reduce((sum, task) => sum + (task.weightage || 0), 0);
  if (total <= 0) return tasks.map((task) => ({ ...task, weightage: 0 }));

  return tasks.map((task) => ({
    ...task,
    weightage: Number((((task.weightage || 0) / total) * 100).toFixed(2)),
  }));
}

export function calculateNestedProgress(project: Project): number {
  if (!project.categories.length) return 0;

  const normalizedCategoryWeights = project.categories.map((category) => ({
    ...category,
    contributionWeight: category.contributionWeight ?? 1,
  }));
  const totalCategoryWeight = normalizedCategoryWeights.reduce(
    (sum, category) => sum + (category.contributionWeight ?? 0),
    0
  );
  if (totalCategoryWeight <= 0) return 0;

  let totalProgress = 0;
  let totalWeightedCategories = 0;

  normalizedCategoryWeights.forEach((category) => {
    if (!category.tasks.length) return;

    const totalWeight = category.tasks.reduce((sum, task) => sum + task.weightage, 0);
    const completedWeight = category.tasks
      .filter((task) => task.isCompleted)
      .reduce((sum, task) => sum + task.weightage, 0);

    if (totalWeight > 0) {
      const categoryProgress = (completedWeight / totalWeight) * 100;
      const categoryShare = ((category.contributionWeight ?? 0) / totalCategoryWeight) * 100;
      totalProgress += (categoryProgress * categoryShare) / 100;
      totalWeightedCategories += categoryShare;
    }
  });

  if (totalWeightedCategories === 0) return 0;

  return Math.round(totalProgress);
}

export function hydrateProject(project: Project): Project {
  const hydratedCategories = project.categories.map((category) => ({
    ...category,
    contributionWeight: category.contributionWeight ?? 1,
    tasks: category.tasks,
  }));

  return {
    ...project,
    status: project.status ?? 'active',
    messages: project.messages ?? [],
    totalProgress: calculateNestedProgress({ ...project, categories: hydratedCategories }),
    categories: hydratedCategories,
  };
}
