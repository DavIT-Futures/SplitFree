import { categoryIcon, categoryName, CATEGORIES, guessCategory } from '@/money/categories';

describe('categories', () => {
  it.each([
    ['Paliwo Orlen', 'fuel'],
    ['Zakupy w Biedronce', 'groceries'],
    ['Kolacja', 'food'],
    ['Pizza!', 'food'],
    ['Airbnb Split', 'stay'],
    ['Bilety na prom', 'transport'],
    ['Prąd za grudzień', 'bills'],
    ['Czynsz', 'home'],
    ['Prezent dla Ani', 'gifts'],
    ['Skipass', 'fun'],
    ['Dinner', 'food'],
    ['Groceries', 'groceries'],
  ])('%s → %s', (title, key) => expect(guessCategory(title)).toBe(key));

  it('returns null when nothing fits', () => {
    expect(guessCategory('xyz')).toBeNull();
    expect(guessCategory('')).toBeNull();
  });

  it('has a name and an icon for every category, and a fallback', () => {
    for (const c of CATEGORIES) {
      expect(categoryName(c.key)).toBeTruthy();
      expect(categoryIcon(c.key)).toMatch(/-outline$/);
    }
    expect(categoryName(null)).toBe('Inne');
    expect(categoryIcon('nope')).toBe(categoryIcon('other'));
  });
});

describe('category guesses do not fire on short word prefixes', () => {
  it.each(['Grafik', 'Gazeta', 'Barwniki', 'Lotto'])('%s → null', (title) => expect(guessCategory(title)).toBeNull());
});
