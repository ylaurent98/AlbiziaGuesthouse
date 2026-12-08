function getProvider(){
 const name=process.env.PAYMENT_PROVIDER||'stripe';
 if(name==='stripe') return require('./stripe.cjs');
 throw new Error('Payment provider not implemented');
}
module.exports={getProvider};
