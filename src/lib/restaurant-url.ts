export const getRestaurantPublicPath = (restaurant: {
  id: number;
}) => {
  return `/restaurants/${restaurant.id}/`;
};
