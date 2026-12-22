// Trade contracts for the UI tests: an agreement as the sim's view lists it.
import type { AgreementView } from '@qoti/sim';

/** An offer from Port Amberly for glass, due on day 40; override what the case is about. */
export function mockAgreement(over: Partial<AgreementView> = {}): AgreementView {
  return {
    id: 1,
    neighbor: 'port-amberly',
    neighborName: 'Port Amberly',
    good: 'glass',
    amount: 20,
    delivered: 0,
    price: 625,
    fee: 313,
    offeredDay: 30,
    deadline: 40,
    status: 'offered',
    holds: 14,
    ...over,
  };
}
