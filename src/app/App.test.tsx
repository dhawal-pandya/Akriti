import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFigureStore } from '../store/figureStore';
import { useWorkspaceStore } from '../store/workspaceStore';
import { App } from './App';

// jsdom has no WebGL: these tests exercise the shell and its graceful
// degradation. The real 3D path is covered by Playwright (e2e/).
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  useWorkspaceStore.setState({ inspectorOpen: false, theme: 'dark' });
});

describe('App shell', () => {
  it('stays usable and explains the problem when WebGL is unavailable', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Akriti/ })).toBeInTheDocument();
    expect(screen.getByTestId('renderer-unavailable')).toHaveTextContent(/does not support WebGL/);
    expect(screen.getByTestId('viewport')).toHaveAttribute('data-webgl', 'none');
  });

  it('toggles the theme', async () => {
    render(<App />);
    await userEvent.click(screen.getByTestId('theme-toggle'));
    expect(useWorkspaceStore.getState().theme).toBe('light');
    expect(screen.getByTestId('theme-toggle')).toHaveAccessibleName('Switch to dark theme');
  });

  it('opens and closes the rig inspector', async () => {
    render(<App />);
    expect(screen.queryByTestId('rig-inspector')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('inspector-toggle'));
    expect(screen.getByTestId('rig-inspector')).toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId('rig-inspector')).getByRole('button', { name: 'Close rig inspector' }));
    expect(screen.queryByTestId('rig-inspector')).not.toBeInTheDocument();
  });

  it('switches body model through the selector', async () => {
    render(<App />);
    await userEvent.selectOptions(screen.getByTestId('body-model-select'), 'ubc-female');
    expect(useFigureStore.getState().bodyModelId).toBe('ubc-female');
  });

  it('disables the rig test pose until a model is ready', async () => {
    useFigureStore.setState({ modelStatus: 'loading' });
    render(<App />);
    await userEvent.click(screen.getByTestId('inspector-toggle'));
    expect(screen.getByTestId('rig-check-toggle')).toBeDisabled();
  });
});
