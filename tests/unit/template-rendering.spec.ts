import fc from 'fast-check';
import {
  documentName,
  findPlaceholders,
  formatLetterDate,
  formatNumber,
  letterValues,
  renderTemplate,
  toBanglaDigits,
  validateTemplate,
} from '../../src/letter-templates/template-rendering';
import { escapeHtml, renderPrintHtml } from '../../src/letters/print-view';

const template = { subject_en: 'S {{driver.full_name}}', body_en: 'B', subject_bn: 'স', body_bn: 'ব' };

describe('text-only templates', () => {
  it('formats dates in English and in Bangla with Bangla digits', () => {
    expect(formatLetterDate('2026-12-13', 'en')).toBe('13 December 2026');
    expect(formatLetterDate('2026-12-13', 'bn')).toBe('১৩ ডিসেম্বর ২০২৬');
    expect(formatLetterDate('2027-01-05', 'bn')).toBe('৫ জানুয়ারি ২০২৭');
    expect(toBanglaDigits('0123456789')).toBe('০১২৩৪৫৬৭৮৯');
    expect(formatNumber(3, 'bn')).toBe('৩');
    expect(formatNumber(3, 'en')).toBe('3');
  });

  it('names documents in each language', () => {
    expect(documentName('insurance', 'bn')).toBe('ট্রাকের বিমা');
    expect(documentName('licence', 'en')).toBe('driving licence');
    expect(documentName('other', 'en')).toBe('other');
  });

  it('finds and validates placeholders', () => {
    expect(findPlaceholders('{{ driver.full_name }} and {{x.y}} but not {{#each}}')).toEqual([
      'driver.full_name',
      'x.y',
    ]);
    expect(validateTemplate(template)).toEqual([]);
    expect(validateTemplate({ ...template, body_bn: '{{driver.salary}}' })).toEqual([
      { field: 'body_bn', code: 'UNKNOWN_PLACEHOLDER', meta: { placeholder: 'driver.salary' } },
    ]);
  });

  it('uses the Bangla name for a Bangla letter and falls back to the English one', () => {
    const facts = {
      driverName: 'Karim',
      driverNameBn: 'করিম',
      licenceNumber: 'L',
      companyName: 'C',
      today: '2026-12-13',
    };
    expect(letterValues(facts, 'bn')['driver.full_name']).toBe('করিম');
    expect(letterValues({ ...facts, driverNameBn: null }, 'bn')['driver.full_name']).toBe('Karim');
    expect(letterValues(facts, 'en')['blocked.count']).toBe('');
  });

  it('leaves text without placeholders unchanged (property)', () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => !s.includes('{{')),
        (text) => renderTemplate(text, {}) === text,
      ),
    );
  });

  it('inserts values once and never substitutes inside them (property)', () => {
    fc.assert(
      fc.property(fc.string(), (name) => {
        const rendered = renderTemplate('[{{driver.full_name}}]', {
          'driver.full_name': name,
          'driver.licence_number': 'SECRET',
        });
        return rendered === `[${name}]`;
      }),
    );
  });

  it('escapes any text so no tag survives (property)', () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const escaped = escapeHtml(text);
        return !/[<>"']/.test(escaped) && escaped.replace(/&(lt|gt|quot|#39|amp);/g, '').indexOf('&') === -1;
      }),
    );
  });

  it('builds a print page with every value escaped', () => {
    const html = renderPrintHtml({
      language: 'en',
      companyName: 'A & B',
      date: '13 December 2026',
      recipientName: '<i>x</i>',
      subject: '"Hi"',
      body: 'Line 1\nLine 2\n\nPara <script>',
    });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('To: &lt;i&gt;x&lt;/i&gt;');
    expect(html).toContain('<p>Line 1<br>Line 2</p>');
    expect(html).toContain('<p>Para &lt;script&gt;</p>');
  });
});
