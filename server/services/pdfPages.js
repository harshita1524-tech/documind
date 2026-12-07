import pdf from 'pdf-parse/lib/pdf-parse.js';

// Reads a PDF and returns an array of strings: pages[0] is page 1, and so on
export async function extractPages(buffer) {
  const pages = [];

  await pdf(buffer, {
    pagerender(pageData) {
      return pageData
        .getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false })
        .then((content) => {
          let lastY;
          let text = '';
          for (const item of content.items) {
            if (lastY === item.transform[5] || !lastY) text += item.str;
            else text += '\n' + item.str;
            lastY = item.transform[5];
          }

          const idx = Number.isInteger(pageData.pageIndex) ? pageData.pageIndex : pages.length;
          pages[idx] = text;
          return text;
        });
    },
  });

  return Array.from(pages, (p) => p || '');
}