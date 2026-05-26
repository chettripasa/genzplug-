/**
 * GenZPlug — /store page
 * Merch marketplace with Stripe checkout
 */
import type { NextPage } from "next";
import { useState, useCallback } from "react";
import { useRouter } from "next/router";
import { ShoppingCart, X, Plus, Minus, Search, Filter, Star, Zap } from "lucide-react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Tag, Spinner, Modal, C, F, fmt } from "@/components/ui";
import { storeApi } from "@/lib/api";
import useSWR from "swr";
import toast from "react-hot-toast";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_KEY!);

const CATEGORIES = ["All","clothing","accessories","digital","art","music","other"];

// ─── Checkout form ────────────────────────────────────────────────────────────
function CheckoutForm({ total, onSuccess }: { total: number; onSuccess: () => void }) {
  const stripe   = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");

  const handlePay = async () => {
    if (!stripe || !elements) return;
    setLoading(true); setError("");
    const { error: payErr } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/orders?success=1` },
      redirect: "if_required",
    });
    if (payErr) {
      setError(payErr.message || "Payment failed");
    } else {
      toast.success("Payment successful! 🎉");
      onSuccess();
    }
    setLoading(false);
  };

  return (
    <div>
      <PaymentElement />
      {error && <div style={{ color: C.pink, fontSize: 13, marginTop: 10 }}>{error}</div>}
      <Btn color={C.cyan} full size="lg" loading={loading}
        style={{ marginTop: 20 }} onClick={handlePay}>
        Pay ${total.toFixed(2)} 💳
      </Btn>
    </div>
  );
}

// ─── Product card ─────────────────────────────────────────────────────────────
function ProductCard({ product, onAddToCart }: { product: any; onAddToCart: (p: any) => void }) {
  const [hov, setHov] = useState(false);
  return (
    <Card style={{ padding: 0, overflow: "hidden" }}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      {/* Product image / emoji */}
      <div style={{ height: 180, background: `linear-gradient(135deg,${C.s2},${C.s3})`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 72, position: "relative", overflow: "hidden" }}>
        {product.images?.[0]
          ? <img src={product.images[0]} alt={product.name}
              style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          : <span style={{ filter: `drop-shadow(0 4px 12px ${C.purple}40)` }}>
              {product.emoji || "📦"}
            </span>
        }
        {product.comparePrice && (
          <div style={{ position: "absolute", top: 10, left: 10, background: C.pink,
            color: "#fff", fontSize: 11, fontWeight: 900, padding: "3px 8px", borderRadius: 99 }}>
            SALE
          </div>
        )}
        {hov && (
          <div style={{ position: "absolute", inset: 0, background: "rgba(6,6,15,.5)",
            display: "flex", alignItems: "center", justifyContent: "center",
            animation: "fadeIn .15s ease" }}>
            <Btn color={C.cyan} size="sm" onClick={() => onAddToCart(product)}>
              <ShoppingCart size={13} /> Add to Cart
            </Btn>
          </div>
        )}
      </div>

      <div style={{ padding: "14px 16px" }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: C.text, marginBottom: 4,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {product.name}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
          <Avatar name={product.seller?.displayName || "?"} src={product.seller?.avatar}
            size={18} color={C.purple} />
          <span style={{ fontSize: 11, color: C.muted }}>
            {product.seller?.displayName}
            {product.seller?.isVerified && <span style={{ color: C.cyan }}> ✓</span>}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
          <div style={{ display: "flex", gap: 2 }}>
            {[1,2,3,4,5].map(s => (
              <Star key={s} size={11} fill={s <= Math.round(product.rating || 0) ? C.amber : "none"}
                color={C.amber} />
            ))}
          </div>
          <span style={{ fontSize: 11, color: C.muted }}>
            ({fmt(product.ratingCount || product.totalSold || 0)} sold)
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <span style={{ fontSize: 20, fontWeight: 900, color: C.cyan, fontFamily: F.brand }}>
              ${product.price}
            </span>
            {product.comparePrice && (
              <span style={{ fontSize: 13, color: C.dim, textDecoration: "line-through", marginLeft: 6 }}>
                ${product.comparePrice}
              </span>
            )}
          </div>
          <button onClick={() => onAddToCart(product)}
            style={{ width: 32, height: 32, borderRadius: "50%", border: `1.5px solid ${C.cyan}40`,
              background: C.cyan+"15", cursor: "pointer", display: "flex",
              alignItems: "center", justifyContent: "center" }}>
            <Plus size={14} color={C.cyan} />
          </button>
        </div>
      </div>
    </Card>
  );
}

// ─── Store Page ───────────────────────────────────────────────────────────────
const StorePage: NextPage = () => {
  const [cart,       setCart]       = useState<any[]>([]);
  const [cartOpen,   setCartOpen]   = useState(false);
  const [checkoutOpen,setCheckoutOpen] = useState(false);
  const [clientSecret,setClientSecret] = useState("");
  const [category,   setCategory]   = useState("All");
  const [search,     setSearch]     = useState("");
  const [sort,       setSort]       = useState("-totalSold");

  const params = {
    ...(category !== "All" && { category }),
    ...(search && { q: search }),
    sort,
  };
  const { data, isLoading } = useSWR(
    ["/store/products", category, search, sort],
    () => storeApi.getProducts(params).then(r => r.data),
    { revalidateOnFocus: false }
  );
  const products = data?.products || [];

  const addToCart = useCallback((product: any) => {
    setCart(c => {
      const ex = c.find(i => i._id === product._id);
      if (ex) return c.map(i => i._id === product._id ? { ...i, qty: i.qty + 1 } : i);
      return [...c, { ...product, qty: 1 }];
    });
    toast.success(`${product.name} added to cart!`, { icon: "🛒" });
  }, []);

  const removeFromCart = (id: string) => setCart(c => c.filter(i => i._id !== id));
  const updateQty = (id: string, delta: number) => setCart(c =>
    c.map(i => i._id === id ? { ...i, qty: Math.max(1, i.qty + delta) } : i)
  );

  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const tax      = subtotal * 0.0875;
  const shipping = cart.some(i => !i.isDigital) ? 5.99 : 0;
  const total    = subtotal + tax + shipping;
  const cartCount= cart.reduce((s, i) => s + i.qty, 0);

  const handleCheckout = async () => {
    if (!cart.length) return;
    try {
      const items = cart.map(i => ({ productId: i._id, quantity: i.qty }));
      const { data } = await storeApi.checkout(items);
      setClientSecret(data.clientSecret);
      setCartOpen(false);
      setCheckoutOpen(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Checkout failed");
    }
  };

  return (
    <Layout>
      <div style={{ padding: "24px 24px", overflowY: "auto", height: "100vh" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 24, fontWeight: 900, fontFamily: F.brand, color: C.text, marginBottom: 4 }}>
              🛍️ Merch Store
            </div>
            <div style={{ fontSize: 14, color: C.muted }}>Shop exclusive drops from your favorite creators</div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <Btn color={C.purple} size="sm" variant="outline"
              onClick={() => {}}>
              + Sell Merch
            </Btn>
            <button onClick={() => setCartOpen(true)} style={{
              display: "flex", alignItems: "center", gap: 8, padding: "9px 18px",
              background: C.cyan+"20", border: `1.5px solid ${C.cyan}50`,
              borderRadius: 10, color: C.cyan, cursor: "pointer",
              fontFamily: F.body, fontWeight: 700, fontSize: 13, position: "relative",
            }}>
              <ShoppingCart size={15} /> Cart
              {cartCount > 0 && (
                <span style={{ position: "absolute", top: -6, right: -6,
                  background: C.pink, color: "#fff", fontSize: 9, fontWeight: 900,
                  padding: "1px 5px", borderRadius: 99 }}>{cartCount}</span>
              )}
            </button>
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: C.s2,
            border: `1px solid ${C.border}`, borderRadius: 10, padding: "8px 14px", flex: "1 1 200px" }}>
            <Search size={14} color={C.muted} />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search products..."
              style={{ flex: 1, background: "transparent", border: "none", color: C.text,
                fontFamily: F.body, fontSize: 13, outline: "none" }} />
          </div>

          <select value={sort} onChange={e => setSort(e.target.value)}
            style={{ padding: "9px 14px", background: C.s2, border: `1px solid ${C.border}`,
              borderRadius: 10, color: C.text, fontFamily: F.body, fontSize: 12, outline: "none", cursor: "pointer" }}>
            <option value="-totalSold">Best Selling</option>
            <option value="-createdAt">Newest</option>
            <option value="price">Price: Low-High</option>
            <option value="-price">Price: High-Low</option>
            <option value="-rating">Top Rated</option>
          </select>

          <div style={{ display: "flex", gap: 6 }}>
            {CATEGORIES.map(c => (
              <button key={c} onClick={() => setCategory(c)} style={{
                padding: "7px 14px", borderRadius: 99, cursor: "pointer",
                background: category === c ? C.purple+"25" : C.glass,
                border: `1px solid ${category === c ? C.purple+"40" : C.border}`,
                color: category === c ? C.purple : C.muted,
                fontFamily: F.body, fontWeight: 700, fontSize: 12,
                textTransform: "capitalize", transition: "all .15s ease",
              }}>{c}</button>
            ))}
          </div>
        </div>

        {/* Product grid */}
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
            <Spinner size={32} />
          </div>
        ) : products.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🛒</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: C.text }}>No products found</div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: 16 }}>
            {products.map((p: any) => (
              <ProductCard key={p._id} product={p} onAddToCart={addToCart} />
            ))}
          </div>
        )}
      </div>

      {/* Cart drawer */}
      {cartOpen && (
        <>
          <div onClick={() => setCartOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 200 }} />
          <div style={{ position: "fixed", top: 0, right: 0, width: 340, height: "100vh",
            background: C.s1, borderLeft: `1px solid ${C.border}`, zIndex: 300,
            display: "flex", flexDirection: "column", animation: "slideRight .25s ease" }}>
            <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`,
              display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: C.text, fontFamily: F.brand }}>
                🛒 Cart ({cartCount})
              </div>
              <X size={18} color={C.muted} style={{ cursor: "pointer" }} onClick={() => setCartOpen(false)} />
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>
              {cart.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: C.muted }}>
                  <div style={{ fontSize: 40, marginBottom: 10 }}>🛒</div>
                  Your cart is empty
                </div>
              ) : (
                cart.map(item => (
                  <div key={item._id} style={{ display: "flex", gap: 12, padding: "12px 0",
                    borderBottom: `1px solid ${C.border}` }}>
                    <div style={{ width: 52, height: 52, borderRadius: 10, background: C.s2,
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, flexShrink: 0 }}>
                      {item.emoji || item.images?.[0]
                        ? <img src={item.images?.[0]} alt="" style={{ width:"100%",height:"100%",objectFit:"cover",borderRadius:10 }} />
                        : item.emoji || "📦"}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 4,
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.name}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button onClick={() => updateQty(item._id, -1)}
                          style={{ width: 22, height: 22, borderRadius: "50%", border: `1px solid ${C.border}`,
                            background: C.glass, cursor: "pointer", display: "flex",
                            alignItems: "center", justifyContent: "center" }}>
                          <Minus size={10} color={C.muted} />
                        </button>
                        <span style={{ fontSize: 13, fontWeight: 700, color: C.text, minWidth: 20, textAlign: "center" }}>
                          {item.qty}
                        </span>
                        <button onClick={() => updateQty(item._id, 1)}
                          style={{ width: 22, height: 22, borderRadius: "50%", border: `1px solid ${C.border}`,
                            background: C.glass, cursor: "pointer", display: "flex",
                            alignItems: "center", justifyContent: "center" }}>
                          <Plus size={10} color={C.muted} />
                        </button>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                      <span style={{ fontSize: 14, fontWeight: 900, color: C.cyan, fontFamily: F.brand }}>
                        ${(item.price * item.qty).toFixed(2)}
                      </span>
                      <button onClick={() => removeFromCart(item._id)}
                        style={{ background: "none", border: "none", cursor: "pointer", color: C.pink }}>
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div style={{ padding: "16px 20px", borderTop: `1px solid ${C.border}` }}>
                {[
                  { l:"Subtotal", v:`$${subtotal.toFixed(2)}` },
                  { l:"Tax (8.75%)", v:`$${tax.toFixed(2)}` },
                  { l:"Shipping", v: shipping ? `$${shipping.toFixed(2)}` : "FREE" },
                ].map(({ l, v }) => (
                  <div key={l} style={{ display: "flex", justifyContent: "space-between",
                    fontSize: 13, color: C.muted, marginBottom: 6 }}>
                    <span>{l}</span><span>{v}</span>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between",
                  fontSize: 18, fontWeight: 900, color: C.cyan, fontFamily: F.brand,
                  marginTop: 10, marginBottom: 16 }}>
                  <span>Total</span><span>${total.toFixed(2)}</span>
                </div>
                <Btn color={C.cyan} full size="lg" onClick={handleCheckout}>
                  Checkout →
                </Btn>
              </div>
            )}
          </div>
        </>
      )}

      {/* Stripe checkout modal */}
      <Modal open={checkoutOpen} onClose={() => setCheckoutOpen(false)} title="Complete Purchase" width={480}>
        {clientSecret ? (
          <Elements stripe={stripePromise} options={{
            clientSecret,
            appearance: { theme: "night", variables: { colorPrimary: C.cyan, colorBackground: C.s2 } },
          }}>
            <CheckoutForm total={total} onSuccess={() => { setCheckoutOpen(false); setCart([]); }} />
          </Elements>
        ) : (
          <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
            <Spinner size={32} />
          </div>
        )}
      </Modal>
    </Layout>
  );
};

export default StorePage;
