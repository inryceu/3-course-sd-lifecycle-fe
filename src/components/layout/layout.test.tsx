import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderWithRouter } from '../../test-utils';
import { Layout } from './Layout';

const auth = vi.hoisted(() => ({
  user: { id: 'u1', displayName: 'Ann' },
  sessionExpired: false,
  logout: vi.fn(),
}));
vi.mock('../../features/auth', () => ({ useAuth: () => auth }));
vi.mock('../../features/notifications', () => ({ NotificationsBell: () => null }));

function app() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/boards/:id" element={<textarea aria-label="Draft" defaultValue="" />} />
      </Route>
    </Routes>
  );
}

beforeEach(() => {
  auth.sessionExpired = false;
  auth.logout.mockReset();
});

describe('Layout session expiry (FE-6)', () => {
  it('shows no session banner while the session is valid', () => {
    renderWithRouter(app(), '/boards/b1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the page and its input, and ends the session only when the user asks', async () => {
    const { rerender } = renderWithRouter(app(), '/boards/b1');
    await userEvent.type(screen.getByLabelText('Draft'), 'long description');

    auth.sessionExpired = true; // AuthProvider re-renders the tree when a request gets a 401
    rerender(<MemoryRouter initialEntries={['/boards/b1']}>{app()}</MemoryRouter>);

    expect(screen.getByRole('alert')).toHaveTextContent(/session has expired/i);
    expect(screen.getByLabelText('Draft')).toHaveValue('long description');
    expect(auth.logout).not.toHaveBeenCalled();

    // ProtectedRoute routes to /login with the return path once logout() clears the user.

    await userEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
