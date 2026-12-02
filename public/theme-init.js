try {
  var saved = localStorage.getItem('color-scheme');
  var content = (saved === 'light' || saved === 'dark') ? saved : 'light dark';
  var csMeta = document.querySelector('meta[name="color-scheme"]');
  if (csMeta) csMeta.content = content;
  var isDark = content === 'dark' || (content === 'light dark' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var tcMeta = document.querySelector('meta[name="theme-color"]');
  if (tcMeta) tcMeta.content = isDark ? '#171412' : '#F5EFE6';
} catch (e) {}
