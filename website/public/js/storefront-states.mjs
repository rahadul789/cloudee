// Only the backend can confirm coverage. Empty search results alone cannot.
export function discoveryState({ hasLocation, search = '', filter = 'all', result }) {
  if (result.items?.length) return null;
  if (search.trim()) return { kind: 'search', title: 'খুঁজে পেলাম না, আবার খুঁজি?', text: 'বানান বদলে বা অন্য খাবার ও রেস্টুরেন্টের নাম দিয়ে চেষ্টা করুন।', action: 'clear', label: 'সার্চ মুছে সব দেখুন' };
  if (hasLocation && result.areaHasRestaurants === false) return { kind: 'outside', title: 'এই ঠিকানায় এখনো পৌঁছাইনি।', text: 'আপনার নির্বাচিত ঠিকানায় এখন Foodbela ডেলিভারি নেই। অন্য ঠিকানা বেছে নিন অথবা আমাদের সার্ভিস এলাকাগুলো দেখুন।', action: 'location', label: 'অন্য ঠিকানা বাছাই করুন' };
  if (filter === 'open' && result.areaHasRestaurants === true) return { kind: 'closed', title: 'একটু বিরতিতে আপনার রেস্টুরেন্টগুলো।', text: 'এই এলাকার রেস্টুরেন্টগুলো এখন বন্ধ। সব রেস্টুরেন্ট দেখে আবার খোলার সময় জেনে নিন।', action: 'reset', label: 'সব রেস্টুরেন্ট দেখুন' };
  if (filter !== 'all') return { kind: 'filter', title: 'এই ফিল্টারে কিছু পাওয়া যায়নি।', text: 'ফিল্টার সরিয়ে অন্য রেস্টুরেন্টগুলো দেখে নিন।', action: 'reset', label: 'ফিল্টার মুছে দেখুন' };
  return { kind: 'empty', title: hasLocation ? 'এই মুহূর্তে রেস্টুরেন্ট পাওয়া যাচ্ছে না।' : 'আপনার খাবারের গল্প শুরু হোক।', text: hasLocation ? 'কিছুক্ষণ পরে আবার চেষ্টা করুন বা অন্য ডেলিভারির ঠিকানা বেছে নিন।' : 'ঠিকানা বেছে নিন। আপনার কাছে কোন রেস্টুরেন্টগুলো আছে, দেখিয়ে দেব।', action: hasLocation ? 'retry' : 'location', label: hasLocation ? 'আবার চেষ্টা করুন' : 'ডেলিভারির ঠিকানা দিন' };
}
