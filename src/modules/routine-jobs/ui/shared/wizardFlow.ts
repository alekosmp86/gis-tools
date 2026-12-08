export interface WizardFlow<TStep extends string> {
  order: readonly TStep[];
  review: TStep;
}

export const stepAfterOf = <TStep extends string>(flow: WizardFlow<TStep>, step: TStep, delta: number): TStep =>
  flow.order[flow.order.indexOf(step) + delta] ?? step;

/** Going forward stops at the first step that cannot be passed; going back always lands where asked. */
export function landingStepOf<TStep extends string, TState extends { step: TStep }>(
  flow: WizardFlow<TStep>,
  state: TState,
  target: TStep,
  canContinue: (state: TState) => boolean
): TStep {
  const from = flow.order.indexOf(state.step);
  const to = flow.order.indexOf(target);
  if (to <= from) return target;
  const limit = Math.min(to, flow.order.indexOf(flow.review));
  for (let index = from; index < limit; index++) {
    const step = flow.order[index];
    if (!canContinue({ ...state, step })) return step;
  }
  return target;
}
