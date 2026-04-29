/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './login.html',
    './src/**/*.{vue,js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontSize: {
        'xs':   ['12px', { lineHeight: '16px' }],
        'sm':   ['13px', { lineHeight: '20px' }],
        'base': ['14px', { lineHeight: '22px' }],
        'lg':   ['16px', { lineHeight: '24px' }],
        'xl':   ['18px', { lineHeight: '26px' }],
        '2xl':  ['20px', { lineHeight: '28px' }],
        '3xl':  ['24px', { lineHeight: '32px' }],
        '4xl':  ['28px', { lineHeight: '34px' }],
      },
      colors: {
        accent: {
          DEFAULT: '#8c7cf0',
          strong: '#7665ec',
          soft: 'rgba(140, 124, 240, 0.13)',
        },
        ink: {
          DEFAULT: '#2d3748',
          soft: '#5c6678',
          faint: '#9390ad',
        },
        surface: 'rgba(255, 255, 255, 0.78)',
        pink: {
          DEFAULT: '#d99afc',
          soft: 'rgba(217, 154, 252, 0.16)',
        },
        mint: {
          DEFAULT: '#9bd8b6',
          soft: 'rgba(155, 216, 182, 0.18)',
        },
        sun: {
          DEFAULT: '#ffd788',
          soft: 'rgba(255, 215, 136, 0.2)',
        },
        danger: {
          DEFAULT: '#e67388',
          soft: 'rgba(230, 115, 136, 0.14)',
        },
        success: {
          DEFAULT: '#5aa885',
          soft: 'rgba(90, 168, 133, 0.18)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'sans-serif'],
        mono: ['Cascadia Code', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      borderRadius: {
        '3xl': '34px',
        '2xl': '28px',
        xl: '24px',
        lg: '20px',
        md: '16px',
        sm: '12px',
      },
      boxShadow: {
        xl: '0 34px 80px rgba(133, 117, 192, 0.14)',
        lg: '0 20px 42px rgba(151, 136, 215, 0.12)',
        md: '0 12px 26px rgba(167, 152, 221, 0.1)',
        sm: '0 8px 18px rgba(181, 168, 228, 0.08)',
      },
      backdropBlur: {
        glass: '18px',
        'glass-sm': '10px',
      },
    },
  },
  plugins: [],
}
