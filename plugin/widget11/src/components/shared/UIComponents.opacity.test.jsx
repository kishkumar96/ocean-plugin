import React from 'react';
import { render, screen } from '@testing-library/react';
import { OpacityControl } from './UIComponents';

test('overlay opacity label shows percent, not the 0-1 value', () => {
  render(<OpacityControl opacity={1} onOpacityChange={() => {}} formatPercent={(n) => `${n}%`} />);
  expect(screen.getByText('100%')).toBeInTheDocument();
  expect(screen.queryByText('1%')).toBeNull();
});
