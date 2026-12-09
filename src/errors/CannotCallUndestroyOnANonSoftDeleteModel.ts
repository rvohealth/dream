import Dream from '../Dream.js'

export default class CannotCallUndestroyOnANonSoftDeleteModel extends Error {
  constructor(
    private dreamClass: typeof Dream,
    private methodName: string = 'undestroy'
  ) {
    super()
  }

  public override get message() {
    return `
Cannot call "${this.methodName}" on a non-SoftDelete model. Ensure that your
model has @SoftDelete applied before calling "${this.methodName}":

@SoftDelete()
class ${this.dreamClass.sanitizedName} extends ApplicationModel {
  ...
}
    `
  }
}
