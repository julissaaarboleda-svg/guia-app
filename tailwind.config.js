/** @type {import('tailwindcss').Config} */
module.exports = {
    // Hover styles only on devices that really hover. On iPhone, a tap that reveals hover-only
    // content gets swallowed, so buttons needed two taps.
    future: { hoverOnlyWhenSupported: true },
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
  	extend: {
  		fontFamily: {
  			serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
  			heading: ['"Cormorant Garamond"', 'Georgia', 'serif'],
  			body: ['"Inter"', '-apple-system', 'sans-serif'],
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		fontSize: {
  			'display': ['2.125rem', { lineHeight: '2.5rem', fontWeight: '700' }],
  			'h2': ['1.625rem', { lineHeight: '2rem', fontWeight: '700' }],
  			'h3': ['1.25rem', { lineHeight: '1.625rem', fontWeight: '500' }],
  			'h4': ['1.125rem', { lineHeight: '1.5rem', fontWeight: '500' }],
  			'body-lg': ['1rem', { lineHeight: '1.5rem' }],
  			'body': ['0.875rem', { lineHeight: '1.25rem' }],
  			'caption': ['0.75rem', { lineHeight: '1rem' }],
  			'small': ['0.6875rem', { lineHeight: '0.875rem' }],
  		},
  		colors: {
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			brown: 'hsl(var(--accent))',
  			beige: 'hsl(var(--secondary))',
  			cream: 'hsl(var(--background))',
  			success: 'hsl(var(--success))',
  			info: 'hsl(var(--info))',
  			warning: 'hsl(var(--warning))',
  			alert: 'hsl(var(--alert))',
  			sage: 'hsl(var(--sage))',
  			olive: 'hsl(var(--olive))',
  			charcoal: 'hsl(var(--charcoal))',
  			forest: 'hsl(var(--forest))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}
