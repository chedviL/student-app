import { it, expect, beforeEach } from 'vitest';
import { mustChoosePassword, notePasswordLink, passwordChosen } from '../../utils/passwordLink';
import { clearPersistentState } from '../../hooks/usePersistentState';

beforeEach(() => sessionStorage.clear());

it.each(['invite', 'recovery'])('%s link: a password must be chosen, until it is', (type) => {
  notePasswordLink(`#access_token=x&refresh_token=r&type=${type}`);
  expect(mustChoosePassword()).toBe(true);
  notePasswordLink(''); // a refresh, after the address was cleaned
  expect(mustChoosePassword()).toBe(true);
  passwordChosen();
  expect(mustChoosePassword()).toBe(false);
});
it('an ordinary visit, another link type or an expired link do not ask', () => {
  for (const h of ['', '#', '#access_token=x&type=signup', '#error=access_denied&type=invite']) notePasswordLink(h);
  expect(mustChoosePassword()).toBe(false);
});
it('logout clears it, so the next person on this computer is not asked', () => {
  notePasswordLink('#access_token=x&type=invite');
  clearPersistentState();
  expect(mustChoosePassword()).toBe(false);
});
