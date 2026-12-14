import { describe, expect, it } from 'vitest';
import { decodeXmlEntities, getXmlAttr } from './xml';

describe('XML entity decoding (M1)', () => {
  it('decodes every entity exactly once, ampersand last', () => {
    expect(decodeXmlEntities('&amp;lt; &amp;#38; &lt; &gt; &quot; &apos; &#65; &#x42; &bogus;')).toBe(
      `&lt; &#38; < > " ' A B &bogus;`
    );
  });

  it('keeps invalid numeric references as they are', () => {
    expect(decodeXmlEntities('&#x110000; &#; &#xyz; &#xD800;')).toBe('&#x110000; &#; &#xyz; �');
  });

  it('resolves entities inside attribute values', () => {
    expect(getXmlAttr('table:name="A&amp;lt;B" table:style-name="co1"', 'table:name')).toBe('A&lt;B');
  });
});
