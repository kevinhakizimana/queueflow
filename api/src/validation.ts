export type WorkState = 'queued' | 'running' | 'completed' | 'failed';
export const states: WorkState[] = ['queued', 'running', 'completed', 'failed'];
const transitions: Record<WorkState, WorkState[]> = {
  queued: ['running', 'failed'],
  running: ['completed', 'failed'],
  completed: [],
  failed: ['queued'],
};
export function canTransition(from: WorkState, to: WorkState) {
  return transitions[from]?.includes(to) ?? false;
}
export function validItem(value: any): boolean {
  return typeof value?.title === 'string' && value.title.trim().length > 0 && value.title.trim().length <= 160
    && (value.description === undefined || typeof value.description === 'string' && value.description.length <= 4000)
    && ['low','normal','high'].includes(value.priority);
}
