const {stripeClient}=require('./stripe-client.cjs');
async function createCheckout({amount,description,orderId,live=false,installment=false}){
 if(live){if(process.env.PAYMENT_MODE!=='live'||(installment?process.env.ENABLE_LIVE_INSTALLMENTS:process.env.ENABLE_LIVE_INITIAL_CHECKOUT)!=='true'||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||''))throw new Error('Live checkout disabled');}else if(!/^sk_test_/.test(process.env.STRIPE_SECRET_KEY||''))throw new Error('Test key required');
 const stripe=stripeClient(process.env.STRIPE_SECRET_KEY);
 const site=new URL(process.env.PUBLIC_SITE_URL||'https://albizia-stay.vercel.app/');
 if(site.protocol!=='https:'||site.username||site.password)throw Error('Invalid public site URL');
 const returnUrl=new URL('/',site).href;
 const session=await stripe.checkout.sessions.create({
      ui_mode:'hosted_page',
      mode:'payment',
      metadata:{order_id:orderId},
      billing_address_collection:'auto',
      phone_number_collection:{enabled:false},
      automatic_tax:{enabled:false},
      allow_promotion_codes:false,
      submit_type:'auto',
      integration_identifier:'hosted_web_0001',
      origin_context:'web',
      success_url:returnUrl+'?session_id={CHECKOUT_SESSION_ID}',
      cancel_url:returnUrl,
      line_items:[{price_data:{currency:'ron',unit_amount:amount,product_data:{name:description}},quantity:1}]
    },{idempotencyKey:'checkout-'+orderId});
 return {url:session.url,checkoutId:session.id};
}
module.exports={createCheckout};
