const brandIcon = 'data:image/svg+xml,' + encodeURIComponent(BRAND.icon);
document.querySelector('link[rel="icon"]').href = brandIcon;
const brandImage = document.createElement('img');
brandImage.src = brandIcon;
brandImage.alt = '';
document.getElementById('app-brand').append(brandImage, BRAND.name);
for (const color of ['obsidian', 'teal', 'gold', 'white']) {
  document.documentElement.style.setProperty('--brand-' + color, BRAND.colors[color]);
}
