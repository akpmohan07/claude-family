// Welcome-page onboarding as a pure state machine. State is plain JSON so it can be saved and resumed.
//   owner:  role → ownerName → explain → members → done
//   member: role → invite → explain → signingOut → signIn → done

export const initialState = () => ({ step: 'role' });

const BACK = {
  ownerName: () => 'role',
  invite: () => 'role',
  explain: (s) => (s.role === 'owner' ? 'ownerName' : 'invite'),
  members: () => 'explain',
};

export function next(state, event) {
  const s = state;
  const to = (step, extra = {}) => ({ ...s, ...extra, step });
  if (event.type === 'back') return BACK[s.step] ? to(BACK[s.step](s)) : s;

  switch (`${s.step}:${event.type}`) {
    case 'role:chooseOwner':
      return { step: 'ownerName', role: 'owner', members: [] };
    case 'role:chooseMember':
      return { step: 'invite', role: 'member' };
    case 'ownerName:setName': {
      const name = String(event.name ?? '').trim();
      return name ? to('explain', { ownerName: name }) : s;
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
