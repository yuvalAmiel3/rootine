import type { PlantCondition } from '@rootine/shared';
import { symptomCauses, symptomLabels } from '@rootine/shared';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { healthyCondition, symptomCondition, unclearCondition } from '@/test/fixtures';
import identifyResultSource from './identify-result.tsx?raw';
import { IdentifyResult } from './identify-result';

const swiss = {
  commonName: 'Swiss cheese plant',
  scientificName: 'Monstera deliciosa',
  confidence: 0.92,
};

function renderSheet(condition: PlantCondition, confidence = 0.92) {
  return render(
    <MemoryRouter>
      <IdentifyResult
        photoUrl="blob:p"
        candidates={[{ ...swiss, confidence }]}
        condition={condition}
        selected={0}
        onSelect={vi.fn()}
        onTypeIt={vi.fn()}
        photoNote={null}
        action={<button type="button">Add to my plants</button>}
      >
        <p>fields</p>
      </IdentifyResult>
    </MemoryRouter>,
  );
}

describe('IdentifyResult: the match pill', () => {
  it.each([
    [0.92, 'Very likely a match', 'bg-ok-soft', 'text-ok-ink'],
    [0.55, 'Likely a match', 'bg-ok-soft', 'text-ok-ink'],
    [0.3, 'Possible match', 'bg-accent', 'text-accent-foreground'],
  ])(
    'at confidence %s says "%s" in %s (green only when the model is fairly sure)',
    (confidence, label, bg, text) => {
      renderSheet(healthyCondition, confidence);
      expect(screen.getByText(label)).toHaveClass(bg, text);
    },
  );
});

describe('IdentifyResult: a match the user picked', () => {
  it('says "Your pick" in the neutral pill, whatever the confidence', () => {
    render(
      <MemoryRouter>
        <IdentifyResult
          photoUrl="blob:p"
          candidates={[swiss]}
          condition={healthyCondition}
          selected={0}
          userPick
          onSelect={vi.fn()}
          onTypeIt={vi.fn()}
          photoNote={null}
          action={null}
        >
          <p>fields</p>
        </IdentifyResult>
      </MemoryRouter>,
    );
    const pill = screen.getByText('Your pick');
    expect(pill).toHaveClass('bg-accent', 'text-accent-foreground');
    expect(pill).not.toHaveClass('bg-ok-soft');
    expect(screen.queryByText(/a match$/)).not.toBeInTheDocument();
  });
});

describe('IdentifyResult: the photo', () => {
  it('is clean: no viewfinder corners over it (they belong to the Identifying screen)', () => {
    renderSheet(healthyCondition);
    expect(screen.getByAltText('Your photo')).toBeInTheDocument();
    expect(document.querySelector('.splash-vf, .splash-corner, .splash-scan')).toBeNull();
  });
});

describe('IdentifyResult: the health read', () => {
  it('healthy: a green "No problems spotted" pill with a check icon, and no card', () => {
    renderSheet(healthyCondition);
    const pill = screen.getByText('No problems spotted');
    expect(pill).toHaveClass('bg-ok-soft', 'text-ok-ink');
    expect(pill.querySelector('svg')).toBeInTheDocument();
    expect(screen.queryByText('Common causes')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('symptom: a warm card with the heading, the three causes as "title: question" and the closing line', () => {
    renderSheet(symptomCondition);
    const card = screen.getByRole('region', { name: 'Yellow leaves spotted' });
    expect(card).toHaveClass('bg-warn-soft', 'text-warn-ink');
    expect(card.querySelector('svg')).toBeInTheDocument(); // the eye
    expect(within(card).getByText('Common causes')).toHaveClass('font-mono', 'uppercase');

    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    symptomCauses.yellowing_lower_leaves.forEach((cause, i) => {
      expect(items[i]!.querySelector('strong')).toHaveTextContent(`${cause.title}:`);
      expect(items[i]).toHaveTextContent(`${cause.title}: ${cause.question}`);
    });
    expect(card.lastElementChild).toHaveTextContent(
      "Check again in about a week. A new photo shows if it's getting better.",
    );
    expect(screen.queryByText('No problems spotted')).not.toBeInTheDocument();
  });

  it('several symptoms: the most urgent one gives the heading and causes, the others are listed by name in priority order, closing line last', () => {
    // The model's order is brown_tips, pests_visible, drooping; the fixed priority is pests, drooping, tips.
    renderSheet({
      status: 'symptom',
      symptoms: ['brown_tips', 'pests_visible', 'drooping'],
      note: null,
    });
    const card = screen.getByRole('region', { name: symptomLabels.pests_visible.heading });

    expect(
      within(card)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('strong')!.textContent),
    ).toEqual(symptomCauses.pests_visible.map((cause) => `${cause.title}:`));
    expect(within(card).getByText('Also spotted: Drooping, Brown leaf tips.')).toBeInTheDocument();
    expect(card).not.toHaveTextContent(symptomCauses.brown_tips[0]!.title); // their causes are not shown
    expect(card.lastElementChild).toHaveTextContent('Check again in about a week.');
  });

  it('the heading does not depend on the order the model listed the symptoms in', () => {
    const { unmount } = renderSheet({
      status: 'symptom',
      symptoms: ['yellowing_lower_leaves', 'brown_spots'],
      note: null,
    });
    expect(
      screen.getByRole('region', { name: symptomLabels.brown_spots.heading }),
    ).toBeInTheDocument();
    unmount();
    renderSheet({
      status: 'symptom',
      symptoms: ['brown_spots', 'yellowing_lower_leaves'],
      note: null,
    });
    expect(
      screen.getByRole('region', { name: symptomLabels.brown_spots.heading }),
    ).toBeInTheDocument();
  });

  it('a single symptom has no "Also spotted" line', () => {
    renderSheet(symptomCondition);
    expect(screen.queryByText(/Also spotted/)).not.toBeInTheDocument();
  });

  it('unclear: one quiet neutral line, with no pill, no card and no green or warm colors', () => {
    renderSheet(unclearCondition);
    const line = screen.getByText("Couldn't see the leaves clearly. Try again in daylight.");
    expect(line).toHaveClass('text-muted-foreground');
    expect(line.className).not.toMatch(/ok|warn|destructive/);
    expect(line.querySelector('svg')).toBeInTheDocument();
    expect(screen.queryByText('No problems spotted')).not.toBeInTheDocument();
    expect(screen.queryByText('Common causes')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it("unclear: the model's note stays hidden", () => {
    renderSheet({ status: 'unclear', symptoms: [], note: 'Too dark to say.' });
    expect(screen.queryByText(/Too dark/)).not.toBeInTheDocument();
  });

  it("shows the model's note and the sources nowhere", () => {
    renderSheet({
      status: 'symptom',
      symptoms: ['drooping'],
      note: 'The AI says: the soil looks dry.',
    });
    expect(screen.queryByText(/The AI says/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('https://');
  });

  it('keeps the plant name as the only h1, and the card heading is an h2', () => {
    renderSheet(symptomCondition);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Yellow leaves spotted' }),
    ).toBeInTheDocument();
  });

  it('uses design tokens only: no hex, rgb or white/black in the sheet', () => {
    expect(identifyResultSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(identifyResultSource).not.toMatch(/\b(?:rgb|rgba|hsl|oklch)\(/);
    expect(identifyResultSource).not.toMatch(/\b(?:bg|text|border|from|to|via)-(?:white|black)\b/);
  });
});
