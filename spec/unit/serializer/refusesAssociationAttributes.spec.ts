import DreamApp from '../../../src/dream-app/index.js'
import DreamSerializer from '../../../src/serializer/DreamSerializer.js'
import ObjectSerializer from '../../../src/serializer/ObjectSerializer.js'
import dreamConfCb from '../../../test-app/app/conf/dream.js'
import Collar from '../../../test-app/app/models/Collar.js'
import Pet from '../../../test-app/app/models/Pet.js'
import Rating from '../../../test-app/app/models/Rating.js'
import User from '../../../test-app/app/models/User.js'

// The boot refusal runs in DreamApp.init, against the registered serializers, so each example
// registers its serializer in place of the test-app's. A declaration Dream refuses at boot cannot
// live in the test-app.
function bootWith(serializers: Record<string, unknown>) {
  vi.spyOn(DreamApp.prototype, 'serializers', 'get').mockReturnValue(serializers as any)
  return DreamApp.init(dreamConfCb)
}

describe('a serializer that declares an association as an attribute', () => {
  context('attribute', () => {
    it('refuses a BelongsTo association in TypeScript and at boot, naming rendersOne', async () => {
      const PetUserSerializer = (data: Pet) =>
        // @ts-expect-error an association is rendered with rendersOne or rendersMany, not attribute
        DreamSerializer(Pet, data).attribute('user', { openapi: 'string' })

      await expect(bootWith({ PetUserSerializer })).rejects.toThrow(
        "PetUserSerializer declares .attribute('user') on Pet, but 'user' is a BelongsTo association"
      )
      await expect(bootWith({ PetUserSerializer })).rejects.toThrow(".rendersOne('user')")
    })

    it('refuses a HasMany association at boot, naming rendersMany', async () => {
      const PetCollarsSerializer = (data: Pet) =>
        DreamSerializer(Pet, data).attribute('collars' as any, { openapi: 'string' })

      await expect(bootWith({ PetCollarsSerializer })).rejects.toThrow(
        "PetCollarsSerializer declares .attribute('collars') on Pet, but 'collars' is a HasMany association"
      )
      await expect(bootWith({ PetCollarsSerializer })).rejects.toThrow(".rendersMany('collars')")
    })

    it('refuses a HasOne association in TypeScript and at boot, naming rendersOne', async () => {
      const PetCollarSerializer = (data: Pet) =>
        // @ts-expect-error an association is rendered with rendersOne or rendersMany, not attribute
        DreamSerializer(Pet, data).attribute('currentCollar', { openapi: 'string' })

      await expect(bootWith({ PetCollarSerializer })).rejects.toThrow(
        "PetCollarSerializer declares .attribute('currentCollar') on Pet, but 'currentCollar' is a HasOne association"
      )
      await expect(bootWith({ PetCollarSerializer })).rejects.toThrow(".rendersOne('currentCollar')")
    })

    it('boots a serializer whose attributes are columns', async () => {
      const PetNameSerializer = (data: Pet) => DreamSerializer(Pet, data).attribute('name')

      await expect(bootWith({ PetNameSerializer })).resolves.toBeInstanceOf(DreamApp)
    })

    it('leaves an ObjectSerializer attribute to the render, which has no model to read associations from', async () => {
      const OwnerSerializer = (data: { user: User }) =>
        ObjectSerializer(data).attribute('user', { openapi: 'string' })

      await expect(bootWith({ OwnerSerializer })).resolves.toBeInstanceOf(DreamApp)
    })
  })

  context('delegatedAttribute', () => {
    it("refuses an association of the target association's model in TypeScript and at boot", async () => {
      const CollarPetUserSerializer = (data: Collar) =>
        // @ts-expect-error an association is rendered with rendersOne or rendersMany, not delegatedAttribute
        DreamSerializer(Collar, data).delegatedAttribute('pet', 'user', { openapi: 'string' })

      await expect(bootWith({ CollarPetUserSerializer })).rejects.toThrow(
        "CollarPetUserSerializer declares .delegatedAttribute('pet', 'user') on Collar, but 'user' is a BelongsTo association of Pet"
      )
      await expect(bootWith({ CollarPetUserSerializer })).rejects.toThrow(".rendersOne('pet'")
    })

    it('refuses an association of any target class of a polymorphic BelongsTo at boot', async () => {
      const RatingRateableUserSerializer = (data: Rating) =>
        DreamSerializer(Rating, data).delegatedAttribute('rateable', 'user' as any, { openapi: 'string' })

      await expect(bootWith({ RatingRateableUserSerializer })).rejects.toThrow(
        "RatingRateableUserSerializer declares .delegatedAttribute('rateable', 'user') on Rating, but 'user' is a BelongsTo association of Composition"
      )
    })

    it("boots a serializer delegating to a column of the target association's model", async () => {
      const CollarPetNameSerializer = (data: Collar) =>
        DreamSerializer(Collar, data).delegatedAttribute('pet', 'name')

      await expect(bootWith({ CollarPetNameSerializer })).resolves.toBeInstanceOf(DreamApp)
    })
  })
})
