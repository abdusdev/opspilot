import { ProductList } from '@/components/product-list';

export default function HomePage() {
  return (
    <main className="page">
      <h1>Gear for your desk</h1>
      <p className="lead">
        Fill a cart and check out as you would anywhere. Payment is simulated, so nothing is ever charged.
      </p>
      <ProductList />
    </main>
  );
}
