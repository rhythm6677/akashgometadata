import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';
import {
  parseCSV,
  normalizeText,
  formatDate,
  parseEpisodeNumbers,
  parseDurationsList
} from './utils/contentHelpers';

test('renders Bulk Content Manager with Sports, Movies, and Drama tabs', () => {
  render(<App />);
  expect(screen.getByText(/Bulk Content Manager/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Sports \/ Highlights/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^Movies$/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^Drama$/i })).toBeInTheDocument();
});

test('Movies tab supports language dropdown, multi-select genres, and bulk/single auto-generation', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /^Movies$/i }));

  expect(screen.getByText(/Movies Metadata Builder/i)).toBeInTheDocument();

  // Language dropdown has Hindi, Bengali, English
  const langSelect = screen.getByLabelText('Languages');
  expect(Array.from(langSelect.options).map((o) => o.value)).toEqual(['Hindi', 'Bengali', 'English']);
  fireEvent.change(langSelect, { target: { value: 'Hindi' } });

  // Multi-select Genres dropdown
  fireEvent.click(screen.getByRole('button', { name: /Select Genres/i }));
  fireEvent.click(screen.getByLabelText('Thriller'));
  fireEvent.click(screen.getByLabelText('Sci-Fi'));

  // Enter single or multiple titles in unified bulk-style textarea
  const titlesInput = screen.getByPlaceholderText(/Amazon Obhijaan, Power/i);
  fireEvent.change(titlesInput, { target: { value: 'Amazon Obhijaan, Power' } });

  fireEvent.click(screen.getByRole('button', { name: /Generate Bulk Movies/i }));

  expect(screen.getByText('AmazonObhijaan')).toBeInTheDocument();
  expect(screen.getByText('AmazonObhijaan_Landscape.jpg')).toBeInTheDocument();
  expect(screen.getByText('AmazonObhijaan_Portrait.jpg')).toBeInTheDocument();
  expect(screen.getByText('AmazonObhijaan.mp4')).toBeInTheDocument();
  expect(screen.getAllByText('Power').length).toBe(2);
  expect(screen.getByText('Power_Landscape.jpg')).toBeInTheDocument();
  expect(screen.getAllByText('Action, Drama, Thriller, Sci-Fi').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Hindi').length).toBeGreaterThan(0);
});

test('parseCSV handles quoted fields with commas and formatDate converts YYYY-MM-DD', () => {
  const csv = 'contentId,keywords,is_free\nAmazonObhijaan,"AmazonObhijaan, Dev, SVF",FALSE\n';
  const rows = parseCSV(csv);
  expect(rows).toEqual([
    ['contentId', 'keywords', 'is_free'],
    ['AmazonObhijaan', 'AmazonObhijaan, Dev, SVF', 'FALSE']
  ]);
  expect(normalizeText('Amazon Obhijaan!')).toBe('AmazonObhijaan');
  expect(formatDate('2099-12-31')).toBe('31-12-2099');
  expect(parseEpisodeNumbers('1-3, 7, 8')).toEqual([1, 2, 3, 7, 8]);
  expect(parseDurationsList('2213, 2290')).toEqual(['2213', '2290']);
});

test('Drama tab asks New vs Existing first and generates 3 tables for New Drama', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /^Drama$/i }));

  expect(screen.getByText(/Is this a New Drama or an Already Existing Drama\?/i)).toBeInTheDocument();
  expect(screen.queryByPlaceholderText(/e\.g\. Aangan$/i)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /New Drama/i }));

  fireEvent.change(screen.getByPlaceholderText(/e\.g\. Aangan$/i), { target: { value: 'Aangan' } });
  fireEvent.change(screen.getByPlaceholderText(/Default: Aangan/i), { target: { value: 'Aangan1' } });
  fireEvent.change(screen.getByPlaceholderText(/e\.g\. 7, 8 or 1-10/i), { target: { value: '7, 8' } });
  fireEvent.change(screen.getByPlaceholderText(/e\.g\. 2213, 2290/i), { target: { value: '2213, 2290' } });
  fireEvent.change(screen.getByPlaceholderText(/e\.g\. aanganep -> aanganep07/i), { target: { value: 'aanganep' } });
  fireEvent.change(screen.getByPlaceholderText(/sajalaly/i), { target: { value: 'sajalaly, humtv' } });

  fireEvent.click(screen.getByRole('button', { name: /Generate Drama Files \(Brands, Series & Episodes\)/i }));

  expect(screen.getByText(/1\. Brands File/i)).toBeInTheDocument();
  expect(screen.getByText(/2\. Series File/i)).toBeInTheDocument();
  expect(screen.getByText(/3\. Episodes File/i)).toBeInTheDocument();

  expect(screen.getAllByText('Aangan_Series').length).toBe(2); // Brand contentId & Series brandId
  expect(screen.getByText('Aangan1_Series_poster.jpg')).toBeInTheDocument();
  expect(screen.getByText('Aangan1_S1_box.jpg')).toBeInTheDocument();
  expect(screen.getByText('Aangan_S1E7')).toBeInTheDocument();
  expect(screen.getByText('Aangan_S1E8')).toBeInTheDocument();
  expect(screen.getByText('Aangan1_S1E7_poster.jpg')).toBeInTheDocument();
  expect(screen.getByText('Aangan_S1E8.mp4')).toBeInTheDocument();
  expect(screen.getByText('aanganep07, sajalaly, humtv')).toBeInTheDocument();
  expect(screen.getByText('aanganep08, sajalaly, humtv')).toBeInTheDocument();
  expect(screen.getByText('2213')).toBeInTheDocument();
  expect(screen.getByText('2290')).toBeInTheDocument();
});

test('Drama tab generates only Episodes file when Already Existing Drama is selected', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /^Drama$/i }));
  fireEvent.click(screen.getByRole('button', { name: /Already Existing Drama/i }));

  fireEvent.change(screen.getByPlaceholderText(/e\.g\. Aangan$/i), { target: { value: 'Aangan' } });
  fireEvent.change(screen.getByPlaceholderText(/e\.g\. 7, 8 or 1-10/i), { target: { value: '9-10' } });

  fireEvent.click(screen.getByRole('button', { name: /Generate Episodes File/i }));

  expect(screen.queryByText(/1\. Brands File/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/2\. Series File/i)).not.toBeInTheDocument();
  expect(screen.getByText(/Episodes File \(2 rows\)/i)).toBeInTheDocument();
  expect(screen.getByText('Aangan_S1E9')).toBeInTheDocument();
  expect(screen.getByText('Aangan_S1E10')).toBeInTheDocument();
  expect(screen.getByText('Aangan S1 E9')).toBeInTheDocument();
});
