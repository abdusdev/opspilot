export interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  imageUrl: string;
}

export interface User {
  id: number;
  email: string;
  name: string;
  avatarUrl: string | null;
}
