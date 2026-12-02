import React from 'react';
import { render, screen } from '@testing-library/react';
import ModernHeader from './ModernHeader';

describe('ModernHeader', () => {
  test('does not claim "Live" and shows both time zones', () => {
    render(<ModernHeader modelRunTime={null} />);
    expect(screen.queryByText(/^Live$/)).toBeNull();
    expect(screen.getByText(/TVT/)).toBeInTheDocument();
    expect(screen.getByText(/UTC/)).toBeInTheDocument();
    expect(screen.getByText('Forecast run time unavailable')).toBeInTheDocument();
  });

  test('shows loading state', () => {
    render(<ModernHeader loading />);
    expect(screen.getByText('Loading forecast…')).toBeInTheDocument();
  });

  test('shows estimated model run and age', () => {
    const run = new Date(Date.now() - 3 * 3600000);
    render(<ModernHeader modelRunTime={run} />);
    expect(screen.getByText(/Model run \(est\.\).*UTC · 3 h ago/)).toBeInTheDocument();
  });

  test('flags an old run', () => {
    render(<ModernHeader modelRunTime={new Date(Date.now() - 50 * 3600000)} />);
    expect(screen.getByText(/may be out of date/)).toBeInTheDocument();
  });
});
