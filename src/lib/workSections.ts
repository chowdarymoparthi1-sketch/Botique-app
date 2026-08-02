import type { Order, OrderAssignment } from './types';

export type WorkSection = 'stitching' | 'maggam';

export function getActiveSections(order: { work_sections?: string | null }): WorkSection[] {
  const raw = order.work_sections;
  if (!raw) return []; // legacy order — no section tracking
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean) as WorkSection[];
  return parts.filter((p) => p === 'stitching' || p === 'maggam');
}

// Roles that belong to a given section
export function rolesForSection(section: WorkSection): string[] {
  if (section === 'stitching') return ['stitching', 'cutting'];
  return ['maggam'];
}

export function sectionAssignments(
  assignments: OrderAssignment[],
  section: WorkSection
): OrderAssignment[] {
  const roles = rolesForSection(section);
  return assignments.filter((a) => roles.includes(a.work_role));
}

export function isSectionComplete(
  assignments: OrderAssignment[],
  section: WorkSection
): boolean {
  const sa = sectionAssignments(assignments, section);
  if (sa.length === 0) return false;
  return sa.every((a) => a.status === 'completed');
}

export function isOrderComplete(
  order: { work_sections?: string | null },
  assignments: OrderAssignment[]
): boolean {
  const sections = getActiveSections(order);
  if (sections.length === 0) return false;
  return sections.every((s) => isSectionComplete(assignments, s));
}

export function completedSectionCount(
  order: { work_sections?: string | null },
  assignments: OrderAssignment[]
): { completed: number; total: number } {
  const sections = getActiveSections(order);
  if (sections.length === 0) return { completed: 0, total: 0 };
  const completed = sections.filter((s) => isSectionComplete(assignments, s)).length;
  return { completed, total: sections.length };
}

export function orderCompletionLabel(
  order: { work_sections?: string | null; status: string },
  assignments: OrderAssignment[]
): string | null {
  const sections = getActiveSections(order);
  if (sections.length === 0) return null; // legacy — no label
  const { completed, total } = completedSectionCount(order, assignments);
  if (completed === 0) return 'Work in Progress';
  if (completed < total) return `Partially Completed (${completed} of ${total} sections completed)`;
  return null; // fully complete — handled by status
}
