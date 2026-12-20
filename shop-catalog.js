const DomashneCatalog = (() => {
  const items = [
    {"id": 1, "name": "Plain Sourdough Bread", "price": 35},
    {"id": 2, "name": "Sourdough Bread with Roasted Garlic", "price": 50},
    {"id": 3, "name": "Sun-Dried Tomatoes & Olives Bread", "price": 50},
    {"id": 4, "name": "Feta Cheese & Fresh Dill Sourdough", "price": 50},
    {"id": 5, "name": "Chocolate Chip Sourdough", "price": 50},
    {"id": 6, "name": "Cinnamon Bun Bread", "price": 50},
    {"id": 7, "name": "Carrot, Walnut & Raisin Sourdough", "price": 50},
    {"id": 8, "name": "Date & Pecan Sourdough", "price": 50},
    {"id": 9, "name": "Apple & Cinnamon Sourdough", "price": 50},
    {"id": 10, "name": "Peanut Butter Sourdough", "price": 50},
    {"id": 11, "name": "Jalapeños & Cheddar Cheese Sourdough", "price": 50},
    {"id": 12, "name": "Mixed Berries & Blueberries Sourdough", "price": 50},
    {"id": 13, "name": "Ube Sweet Purple Potato Sourdough", "price": 50},
    {"id": 14, "name": "Carrot Sticks", "price": 45},
    {"id": 15, "name": "Baby Cucumbers / Cucumbers — Small jar", "price": 42},
    {"id": 16, "name": "Red Onion", "price": 35},
    {"id": 17, "name": "Garden Jar", "price": 47},
    {"id": 18, "name": "Pickled Cabbage, Georgian Style", "price": 55},
    {"id": 19, "name": "Italian Giardiniera", "price": 48},
    {"id": 20, "name": "Shakshuka", "price": 45},
    {"id": 21, "name": "Ajika", "price": 45},
    {"id": 22, "name": "Tomato Sauce", "price": 40},
    {"id": 23, "name": "Sweet Chili Roasted Pepper — Regular", "price": 45},
    {"id": 24, "name": "Sweet Chili Roasted Pepper — Large", "price": 55},
    {"id": 25, "name": "Ukrainian Borshch", "price": 52},
    {"id": 26, "name": "Zucchini Caviar", "price": 45},
    {"id": 27, "name": "Sauerkraut, 500 g", "price": 47},
    {"id": 28, "name": "Sauerkraut, 1 kg", "price": 87},
    {"id": 29, "name": "Apple Jam", "price": 50},
    {"id": 30, "name": "Plum Jam", "price": 50},
    {"id": 31, "name": "Apricot Jam", "price": 50},
    {"id": 32, "name": "Peach Jam", "price": 50},
    {"id": 33, "name": "Bone Broth + Borshcht", "price": 115},
    {"id": 34, "name": "Bone Broth (Beef), 1 L", "price": 65},
    {"id": 35, "name": "Chicken Broth (1 L)", "price": 60},
    {"id": 36, "name": "Beef Tallow, 340 g", "price": 60},
    {"id": 37, "name": "Kholodets, 540 g", "price": 85},
    {"id": 38, "name": "Homemade Jam Crumble Cake", "price": 140},
    {"id": 39, "name": "Homemade Jam Crumble Cake (Small, 2 pieces)", "price": 50},
    {"id": 40, "name": "Sochniki (6 pieces)", "price": 70},
    {"id": 43, "name": "Kombucha, 1 L", "price": 50},
    {"id": 44, "name": "SPECIAL OFFER — Bone Broth (Beef), 3L", "price": 180},
    {"id": 45, "name": "SPECIAL OFFER — Bone Broth (Beef), 5L", "price": 275},
    {id:48,name:'Chicken Liver Spread, 150 g',price:50},
    {id:51,name:'Tushenka',price:75},
    {id:46,name:'COMBO — Sourdough Bread with Roasted Garlic + Ukrainian Borshch',price:115,deliveryIncluded:true},{id:47,name:'COMBO — Shakshuka + Plain Sourdough Bread',price:95,deliveryIncluded:true},{id:49,name:'COMBO — Beef Bone Broth 1 L + Chicken Liver Spread 150 g + Plain Sourdough Bread',price:165,deliveryIncluded:true},{id:50,name:'COMBO — Chicken Liver Spread 150 g + Beetroot Sourdough Bread',price:115,deliveryIncluded:true},
    {id:52,name:'Baby Cucumbers / Cucumbers — Large jar',price:52},
    {id:53,name:"Za’atar & Olive Oil Sourdough",price:50},
    {id:54,name:'Beef Bone Broth + Chicken Broth (1 L each)',price:135,deliveryIncluded:true},
    {id:55,name:'Sourdough Bread Starter',price:60},
    {id:56,name:'Orange & Cranberry Scones (6 pieces)',price:60},
    {id:57,name:'COMBO — Georgian Ajika + Kholodets',price:110},
    {id:58,name:'Combo Deal — Living Solo. Eating Well. — Bread, Spread & Broth',price:140,deliveryIncluded:true},
    {id:59,name:'Chicken Combo Deal — 3 Chicken Broths (1 L each)',price:180,deliveryIncluded:true},
  ];
  const byId = new Map(items.map(item => [String(item.id), item]));
  const includedBrothIds = new Set(items.filter(i => [34, 35].includes(i.id) && i.deliveryIncluded).map(i => i.id));

  function getTotals(cart) {
    let count = 0;
    let subtotal = 0;
    let hasIncludedDelivery = false;
    let hasIncludedBroth = false;
    for (const [id, quantity] of Object.entries(cart)) {
      const item = byId.get(id);
      if (!item || !Number.isSafeInteger(quantity) || quantity <= 0) {
        throw new Error('Invalid cart item');
      }
      count += quantity;
      subtotal += item.price * quantity;
      hasIncludedDelivery ||= item.deliveryIncluded === true;
      hasIncludedBroth ||= includedBrothIds.has(item.id);
    }
    const delivery = count && !hasIncludedDelivery && subtotal < 500 ? 25 : 0;
    return { count, subtotal, delivery, total: subtotal + delivery, hasIncludedDelivery, hasIncludedBroth };
  }

  function getWelcomeQuote(cart) {
    const { subtotal, delivery } = getTotals(cart);
    const discount = Math.round(subtotal * 15);
    return {
      subtotal: subtotal * 100,
      delivery: delivery * 100,
      discount,
      total: (subtotal + delivery) * 100 - discount,
    };
  }

  return { items, getTotals, getWelcomeQuote, includedBrothIds };
})();

if (typeof module !== 'undefined') module.exports = DomashneCatalog;
