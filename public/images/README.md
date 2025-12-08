# Images Folder

Add your images here. These will be publicly accessible at `/images/your-image.png`

## Usage in React components:

```jsx
// For images in the public folder
<img src="/images/logo.png" alt="Logo" />

// Or use the full path
<img src={`${window.location.origin}/images/hero.jpg`} alt="Hero" />
```

## Recommended Images:
- `logo.png` - Your company logo
- `hero.jpg` - Hero section background image
- `favicon.ico` - Browser tab icon
- `og-image.png` - Social media preview image (1200x630px)

## Best Practices:
- Use WebP format for better compression
- Optimize images before uploading (use tools like TinyPNG)
- Use descriptive filenames (e.g., `dashboard-preview.png`)
- Keep file sizes under 500KB when possible
