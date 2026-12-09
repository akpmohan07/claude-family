// Welcome-page onboarding as a pure state machine. State is plain JSON so it can be saved and resumed.
//   owner:  role → risks → ownerName → explain → members → done
//   member: role → invite → explain → signingOut → signIn → done

export const initialState = () => ({ step: 'role' });
export const MAX_NAME = 40; // owner.json allows names of 1–40 characters

const BACK = {
  risks: () => 'role',
  ownerName: () => 'risks',
  invite: () => 'role',
  explain: (s) => (s.role === 'owner' ? 'ownerName' : 'invite'),
  members: () => 'explain',
};

export function next(state, event) {
  const s = state;
  const to = (step, extra = {}) => ({ ...s, ...extra, step });
  if (event.type === 'back') return BACK[s.step] ? to(BACK[s.step](s)) : s;
  if (event.type === 'familyCreated') return s.role === 'owner' ? { ...s, familyId: event.familyId } : s;

  switch (`${s.step}:${event.type}`) {
    case 'role:chooseOwner':
      return { step: 'risks', role: 'owner', members: [] };
    case 'risks:acceptRisks':
      return to('ownerName');
    case 'role:chooseMember':
      return { step: 'invite', role: 'member' };
    case 'ownerName:setName': {
      const name = String(event.name ?? '').trim();
      return name && name.length <= MAX_NAME ? to('explain', { ownerName: name }) : s;
    }
    case 'invite:inviteOk':
      return to('explain', { invite: event.invite });
    case 'explain:agree':
      return to(s.role === 'owner' ? 'members' : 'signingOut', { agreedAt: event.at });
    case 'members:memberAdded':
      return to('members', { members: [...s.members, { ...event.member, inviteCode: event.inviteCode }] });
    case 'members:finish':
      return s.members.length > 0 ? to('done') : s;
    case 'signingOut:signedOut':
      return to('signIn');
    case 'signIn:openedSignIn':
      return to('done');
    default:
      return s;
  }
}

// The Owner's family data is created once, when they first reach the members step.
export const needsFamily = (s) => s.role === 'owner' && s.step === 'members' && !s.familyId;

// What a Member's browser saves when they agree: v2 codes name the family and member; v1 codes only a Project.
export function memberConfigFrom(invite, { browserId, at }) {
  const base = { role: 'member', ownerName: invite.ownerName, memberName: invite.memberName };
  const where = invite.v === 2 ? { familyId: invite.familyId, memberId: invite.memberId } : { memberProjectId: invite.projectId };
  return { ...base, ...where, browserId, agreedAt: at };
}
