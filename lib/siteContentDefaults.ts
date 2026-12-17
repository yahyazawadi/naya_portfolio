export interface HomeCategoryItem {
  src: string;
  title: string;
  subtitle: string;
  href: string;
  type: 'wide' | 'narrow';
}

export interface SocialLinkItem {
  label: string;
  url: string;
  icon?: 'behance' | 'instagram' | 'link';
}

export interface SiteContentData {
  heroSubtitle: string;
  aboutHeadline: string;
  aboutBio1: string;
  aboutBio2: string;
  aboutEmail: string;
  aboutInstagram: string;
  socialLinks?: SocialLinkItem[];
  categories: HomeCategoryItem[];
}

export const DEFAULT_SITE_CONTENT: SiteContentData = {
  heroSubtitle:
    "! I'm a digital & traditional artist,\nillustrator, graphic designer and animator.",
  aboutHeadline:
    "! I'm a digital & traditional artist, illustrator, graphic designer & animator based in Damascus-Syria.",
  aboutBio1:
    'I graduated from the Faculty of Fine Arts of Damascus University, specializing in Graphic Design & Multimedia. I create my work with love and passion for new ideas and turning them into unique artworks. My inspiration mostly comes from my love of anime, cartoons and comics, and I aspire to develop my skills further and become a source of inspiration to others!',
  aboutBio2:
    'I have worked as a freelance Graphic Designer, Digital Artist and I currently work at Spacetoon as a Background Illustrator and Storyboard Artist.',
  aboutEmail: 'khourynaya5@gmail.com',
  aboutInstagram: '@nayakhouryart',
  socialLinks: [
    {
      label: 'Behance',
      url: 'https://www.behance.net/nayakhoury',
      icon: 'behance',
    },
  ],
  categories: [
    {
      src: '/images/DigitalArt&Illustration.webp',
      title: 'Digital Art & Illustrations',
      subtitle: 'Using Krita, StylusX\n& Clip Studio Paint',
      href: '/digital-art',
      type: 'wide',
    },
    {
      src: '/images/traditionalarts&crafts.webp',
      title: 'Traditional Art & Crafts',
      subtitle: 'Paintings made with Water/Acrylic colors\nClay & other crafts',
      href: '/traditional-art',
      type: 'narrow',
    },
    {
      src: '/images/illustrator&photoshop.webp',
      title: 'Graphic Design',
      subtitle:
        'Designing visual identities for brands, companies, and university projects.',
      href: '/graphic-design',
      type: 'narrow',
    },
    {
      src: '/images/Animation&MotionGraphics.webp',
      title: 'Animation & Motion Graphics',
      subtitle: 'Krita, Illustrator, Adobe Animate\n& Adobe After Effects',
      href: '/animation',
      type: 'wide',
    },
  ],
};

